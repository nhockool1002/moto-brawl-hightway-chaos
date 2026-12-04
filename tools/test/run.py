import asyncio, base64, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
        page = await b.new_page(); page.on("pageerror", lambda e: print('ERR',e))
        await page.goto("http://127.0.0.1:5190/imp.html?"+(sys.argv[1] if len(sys.argv)>1 else ''))
        await page.wait_for_function("window.__imp", timeout=150000)
        r = await page.evaluate("window.__imp")
        if isinstance(r,str): print(r)
        else: open('tiger.png','wb').write(base64.b64decode(r[0].split(',')[1])); print('ok', r[1])
        await b.close()
asyncio.run(main())
