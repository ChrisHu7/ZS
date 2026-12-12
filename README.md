# 德国司马化工展示站

静态 HTML、Tailwind CSS 与原生 JavaScript，无前端框架。

## 本地开发

```sh
npm install
npm run dev
```

访问 http://127.0.0.1:8000。开发服务器会同时启动 Tailwind 监听；`assets/styles.css` 成功生成或更新后，通过 SSE 通知已打开的页面刷新。重复写入会合并为一次通知，连接中断后由浏览器自动重连。停止服务使用 `Ctrl+C`。

发布前执行 `npm run build`，语法检查执行 `node --check src/main.js` 和 `node --check scripts/dev-server.js`。

## 文件与约定

- `index.html`：导航、Hero、产品、关于、解决方案、团队及页脚。
- `about.html`：Z&S Ceramco 品牌页面，包含品牌、产品、研发创新、技术支持与环境责任板块；内容图片使用官网远程链接。
- `zs-group.html`：Z&S 集团页面，包含集团概况、理念、价值观、责任与全球布局板块；内容图片使用官网远程链接。
- `product-finder.html`：产品查询工具，关键词搜索与按应用行业、助剂类型筛选，示例数据在页面底部 `window.FINDER_PRODUCTS` 中维护。
- `src/input.css`：字体和页面背景变量、共享组件、响应式规则与动画。
- `src/main.js`：导航、视频、产品 Tab、卡片轮播、产品查询及返回顶部；各初始化函数对缺失元素做空值保护，可在各页面间共用。
- `scripts/dev-server.js`：静态开发服务器、Tailwind 监听及 SSE 自动刷新。
- `assets/styles.css`：编译产物，请修改源 CSS 后重新构建。

默认使用系统字体栈，在 Windows 上回退到微软雅黑；中性色统一使用 Tailwind CSS 的 Gray 色阶，品牌交互使用 Blue。页面底色通过 `--color-page` 配置。采用小屏优先排版，640px 与 1024px 为主要断点，并适配安全区和动态视口高度。动画遵循系统的“减少动态效果”设置；背景视频在离屏或进入后台时暂停，省流量模式下不自动播放。

产品卡片使用 `.product-card`，主要章节标题使用 `.section-title`，避免重复维护长串类名。`data-*` 属性用于 JavaScript 行为，改名时需同步更新脚本。未配置的业务链接仍使用 `#`，上线前需补充真实目标。

## 手动回归

- 320px、390px、768px、桌面宽度下检查横向溢出和内容换行。
- 手机菜单开合、子菜单、Escape 关闭和键盘焦点。
- 产品 Tab 键盘切换、默认八张卡片、展开与收起。
- 解决方案每次移动一张、触摸横向滑动和边界按钮状态。
- 返回顶部、视频暂停及减少动态效果设置。
