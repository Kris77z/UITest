"""
Broken Link Check Skill

检测页面中的死链（404 等错误）。
这是一个确定性 Skill，不需要 LLM。
"""
import asyncio
from typing import List, Dict, Any
from urllib.parse import urljoin, urlparse
import aiohttp

from playwright.async_api import Page

from .base import skill, SkillResult


@skill(
    name="broken_link_check",
    description="检测页面中的死链 (404/5xx 错误)，扫描所有 <a> 标签",
    category="quality",
    deterministic=True
)
async def broken_link_check(page: Page) -> SkillResult:
    """
    检测页面中的死链
    
    扫描页面所有 <a> 标签，发送 HEAD 请求检测链接有效性
    
    Args:
        page: Playwright Page 对象 (已导航到目标页面)
    
    Returns:
        SkillResult 包含检测到的死链
    """
    current_url = page.url
    base_domain = urlparse(current_url).netloc
    
    # 获取所有链接
    links = await page.eval_on_selector_all(
        'a[href]',
        '''elements => elements.map(el => ({
            href: el.href,
            text: el.innerText.trim().substring(0, 50)
        }))'''
    )
    
    # 去重
    unique_urls = {}
    for link in links:
        href = link.get('href', '')
        if href and href not in unique_urls:
            unique_urls[href] = link.get('text', '')
    
    # 过滤需要检测的链接
    urls_to_check = []
    for url, text in unique_urls.items():
        if _should_check_url(url, base_domain):
            urls_to_check.append({'url': url, 'text': text})
    
    # 批量检测链接
    broken_links: List[str] = []
    warnings: List[str] = []
    details: Dict[str, Any] = {
        'total_links': len(links),
        'unique_links': len(unique_urls),
        'checked_links': len(urls_to_check),
        'broken_details': [],
    }
    
    if urls_to_check:
        results = await _check_urls_batch(urls_to_check)
        
        for result in results:
            if result['status'] >= 400:
                broken_links.append(
                    f"[{result['status']}] {result['url']} ({result['text'] or 'no text'})"
                )
                details['broken_details'].append(result)
            elif result['status'] == -1:
                # 请求失败（超时等）
                warnings.append(f"[timeout] {result['url']}")
    
    passed = len(broken_links) == 0
    
    return SkillResult(
        skill_name="broken_link_check",
        passed=passed,
        issues=broken_links,
        warnings=warnings,
        details=details
    )


def _should_check_url(url: str, base_domain: str) -> bool:
    """
    判断是否需要检测该 URL
    """
    # 跳过非 HTTP 链接
    if not url.startswith(('http://', 'https://')):
        return False
    
    # 跳过常见的外部资源
    skip_domains = [
        'google.com', 'facebook.com', 'twitter.com', 'linkedin.com',
        'github.com', 'youtube.com', 'instagram.com', 'pinterest.com',
    ]
    
    parsed = urlparse(url)
    domain = parsed.netloc.lower()
    
    for skip in skip_domains:
        if skip in domain:
            return False
    
    # 跳过锚点链接
    if parsed.path == '' and parsed.fragment:
        return False
    
    # 跳过 javascript: 和 mailto:
    if url.startswith(('javascript:', 'mailto:', 'tel:')):
        return False
    
    return True


async def _check_urls_batch(
    urls: List[Dict[str, str]], 
    concurrency: int = 5, 
    timeout: int = 5
) -> List[Dict[str, Any]]:
    """
    批量检测 URLs
    """
    results = []
    semaphore = asyncio.Semaphore(concurrency)
    
    async def check_one(item: Dict[str, str]) -> Dict[str, Any]:
        url = item['url']
        text = item['text']
        
        async with semaphore:
            try:
                timeout_config = aiohttp.ClientTimeout(total=timeout)
                async with aiohttp.ClientSession(timeout=timeout_config) as session:
                    async with session.head(url, allow_redirects=True) as resp:
                        return {
                            'url': url,
                            'text': text,
                            'status': resp.status,
                        }
            except asyncio.TimeoutError:
                return {'url': url, 'text': text, 'status': -1}
            except Exception as e:
                return {'url': url, 'text': text, 'status': -2, 'error': str(e)}
    
    tasks = [check_one(item) for item in urls]
    results = await asyncio.gather(*tasks)
    
    return list(results)
