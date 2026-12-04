const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage();const dir=path.resolve('docs/design/mockups/gift-detail-calm-20261118');for(const [name,width,height] of [['desktop',1440,1100],['mobile',390,1000]]){await page.setViewportSize({width,height});await page.goto(pathToFileURL(path.join(dir,'index.html')).href);await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:path.join(dir,name+'.png'),fullPage:true});console.log(name,await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,brokenImages:[...document.images].filter(i=>!i.naturalWidth).length,fonts:document.fonts.check('14px Pretendard')})));}await browser.close()})()

