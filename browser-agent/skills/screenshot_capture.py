"""
Screenshot & Visual Diff Skill

截取页面截图并支持像素级视觉对比。
使用 Pillow 进行图像处理和差异检测。
"""
import os
import hashlib
from datetime import datetime
from typing import Optional, Tuple
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw
from playwright.async_api import Page

from .base import skill, SkillResult


# 截图保存目录
SCREENSHOT_DIR = Path(__file__).parent.parent / "screenshots"
BASELINE_DIR = SCREENSHOT_DIR / "baseline"
DIFF_DIR = SCREENSHOT_DIR / "diff"


def ensure_dirs():
    """确保所有目录存在"""
    SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
    BASELINE_DIR.mkdir(parents=True, exist_ok=True)
    DIFF_DIR.mkdir(parents=True, exist_ok=True)


def generate_key(url: str) -> str:
    """根据 URL 生成唯一 key"""
    from urllib.parse import urlparse
    parsed = urlparse(url)
    domain = parsed.netloc.replace(".", "_").replace(":", "_")
    path = parsed.path.replace("/", "_").strip("_") or "index"
    return f"{domain}_{path}"


def get_baseline_path(key: str) -> Path:
    """获取基准截图路径"""
    return BASELINE_DIR / f"{key}.png"


def get_current_path(key: str) -> Path:
    """获取当前截图路径"""
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    return SCREENSHOT_DIR / f"{key}_{timestamp}.png"


def get_diff_path(key: str) -> Path:
    """获取差异图路径"""
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    return DIFF_DIR / f"{key}_diff_{timestamp}.png"


def compare_images(
    baseline_path: Path,
    current_path: Path,
    diff_path: Path,
    threshold: float = 0.01
) -> dict:
    """
    像素级对比两张图片
    
    Args:
        baseline_path: 基准图路径
        current_path: 当前图路径
        diff_path: 差异图保存路径
        threshold: 差异阈值 (0-1)，超过则认为不匹配
    
    Returns:
        对比结果字典
    """
    try:
        baseline = Image.open(baseline_path).convert("RGB")
        current = Image.open(current_path).convert("RGB")
        
        # 如果尺寸不同，先调整
        if baseline.size != current.size:
            # 记录尺寸差异
            size_diff = {
                "baseline": baseline.size,
                "current": current.size,
            }
            # 调整 current 到 baseline 尺寸
            current = current.resize(baseline.size, Image.Resampling.LANCZOS)
        else:
            size_diff = None
        
        # 计算差异
        diff = ImageChops.difference(baseline, current)
        
        # 计算差异像素数量
        diff_data = diff.getdata()
        total_pixels = baseline.size[0] * baseline.size[1]
        
        # 统计有差异的像素 (RGB 差值 > 10)
        diff_pixels = 0
        for pixel in diff_data:
            if isinstance(pixel, tuple):
                if max(pixel) > 10:  # 允许轻微差异
                    diff_pixels += 1
            elif pixel > 10:
                diff_pixels += 1
        
        diff_ratio = diff_pixels / total_pixels
        matched = diff_ratio <= threshold
        
        # 生成差异高亮图
        if diff_pixels > 0:
            # 放大差异使其更明显
            diff_highlight = Image.new("RGB", baseline.size, (255, 255, 255))
            
            # 创建蒙版：差异区域用红色显示
            for x in range(baseline.size[0]):
                for y in range(baseline.size[1]):
                    baseline_pixel = baseline.getpixel((x, y))
                    current_pixel = current.getpixel((x, y))
                    diff_value = max(abs(a - b) for a, b in zip(baseline_pixel, current_pixel))
                    
                    if diff_value > 10:
                        # 差异区域用红色
                        diff_highlight.putpixel((x, y), (255, 0, 0))
                    else:
                        # 无差异区域用灰度
                        gray = sum(current_pixel) // 3
                        diff_highlight.putpixel((x, y), (gray, gray, gray))
            
            diff_highlight.save(diff_path)
        
        return {
            "matched": matched,
            "diff_pixels": diff_pixels,
            "total_pixels": total_pixels,
            "diff_percent": round(diff_ratio * 100, 4),
            "threshold_percent": threshold * 100,
            "size_diff": size_diff,
            "diff_image": str(diff_path) if diff_pixels > 0 else None,
        }
        
    except Exception as e:
        return {
            "matched": False,
            "error": str(e),
        }


@skill(
    name="screenshot_capture",
    description="截取页面截图，支持保存为基准图或与基准图进行像素级对比",
    category="visual",
    deterministic=True
)
async def screenshot_capture(
    page: Page,
    full_page: bool = True,
    as_baseline: bool = False
) -> SkillResult:
    """
    截取页面截图
    
    Args:
        page: Playwright Page 对象
        full_page: 是否截取完整页面 (默认 True)
        as_baseline: 是否保存为基准图 (用于后续对比)
    
    Returns:
        SkillResult 包含截图路径
    """
    try:
        ensure_dirs()
        
        url = page.url
        key = generate_key(url)
        
        # 截图
        viewport = page.viewport_size
        
        if as_baseline:
            # 保存为基准图
            filepath = get_baseline_path(key)
            await page.screenshot(path=str(filepath), full_page=full_page, type="png")
            
            file_size = filepath.stat().st_size
            
            return SkillResult(
                skill_name="screenshot_capture",
                passed=True,
                issues=[],
                warnings=[],
                details={
                    "mode": "baseline",
                    "filepath": str(filepath),
                    "key": key,
                    "file_size_kb": round(file_size / 1024, 2),
                    "full_page": full_page,
                    "viewport": viewport,
                    "url": url,
                }
            )
        else:
            # 截取当前截图
            current_path = get_current_path(key)
            await page.screenshot(path=str(current_path), full_page=full_page, type="png")
            
            file_size = current_path.stat().st_size
            
            # 检查是否有基准图
            baseline_path = get_baseline_path(key)
            
            if baseline_path.exists():
                # 执行对比
                diff_path = get_diff_path(key)
                comparison = compare_images(baseline_path, current_path, diff_path)
                
                if comparison.get("matched"):
                    return SkillResult(
                        skill_name="screenshot_capture",
                        passed=True,
                        issues=[],
                        warnings=[],
                        details={
                            "mode": "compare",
                            "matched": True,
                            "current_path": str(current_path),
                            "baseline_path": str(baseline_path),
                            "comparison": comparison,
                            "url": url,
                        }
                    )
                else:
                    diff_percent = comparison.get("diff_percent", 0)
                    return SkillResult(
                        skill_name="screenshot_capture",
                        passed=False,
                        issues=[f"视觉差异: {diff_percent}% 像素不匹配"],
                        warnings=[],
                        details={
                            "mode": "compare",
                            "matched": False,
                            "current_path": str(current_path),
                            "baseline_path": str(baseline_path),
                            "diff_path": comparison.get("diff_image"),
                            "comparison": comparison,
                            "url": url,
                        }
                    )
            else:
                # 没有基准图，仅保存
                return SkillResult(
                    skill_name="screenshot_capture",
                    passed=True,
                    issues=[],
                    warnings=["无基准图，已保存当前截图。使用 as_baseline=true 创建基准图。"],
                    details={
                        "mode": "capture",
                        "filepath": str(current_path),
                        "key": key,
                        "file_size_kb": round(file_size / 1024, 2),
                        "full_page": full_page,
                        "viewport": viewport,
                        "url": url,
                        "baseline_exists": False,
                    }
                )
        
    except Exception as e:
        return SkillResult(
            skill_name="screenshot_capture",
            passed=False,
            issues=[f"截图失败: {str(e)}"],
            details={"error": str(e)}
        )
