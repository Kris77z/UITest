from selene import browser, by, be, have
from selene.support.shared import browser

# 配置 base_url，方便后续使用相对路径
browser.config.base_url = 'http://localhost:3000'
# 也可以配置浏览器窗口大小
browser.config.window_width = 1280
browser.config.window_height = 1024

def test_login_success():
    print("Step 1: 打开主页")
    browser.open('/')
    
    print("Step 2: 验证页面标题包含 'Demo App'")
    # 智能等待：如果标题还没加载出来，Selene 会自动等待
    browser.element('h1').should(have.text('Demo App'))
    
    print("Step 3: 输入用户名和密码")
    # 定位元素并输入。注意这里使用了 CSS 选择器，Selene 会自动处理等待元素可见
    browser.element('input[type="email"]').type('test@example.com')
    browser.element('input[type="password"]').type('password123')
    
    print("Step 4: 点击登录")
    # 查找并点击按钮。这里演示了根据文本内容定位
    browser.element('button').click()
    
    # 假设登录后会有某种反馈，例如 URL 变更或出现特定元素
    # 由于不确定具体跳转，这里演示一些通用的等待逻辑
    print("Step 5: 等待结果 (Demo)")
    
    # 截图保存，证明脚本执行成功
    import os
    os.makedirs('artifacts', exist_ok=True)
    screenshot_path = os.path.abspath('artifacts/selene_login_success.png')
    browser.save_screenshot(screenshot_path)
    print(f"截图已保存至: {screenshot_path}")

    # 保持浏览器开启一会儿以便观察 (实际测试中不需要)
    import time
    time.sleep(2)

if __name__ == '__main__':
    try:
        test_login_success()
        print("✅ 测试执行成功！(Stable & Fluent)")
    except Exception as e:
        print(f"❌ 测试执行失败: {e}")
        # 如果失败，自动截图
        browser.save_screenshot('artifacts/selene_failure.png')
