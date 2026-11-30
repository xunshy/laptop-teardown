# 本机拆解台

一个可以一步步拆开查看的 3D 笔记本模型，展示这台电脑（ASUS TUF Gaming A15 FA507XV）的真实配置。

- 底部进度条或“开始拆解”按钮分五步拆开机器
- 点击模型、标签或右侧部件清单，查看该部件的参数
- 3D 模型是结构示意；参数来自本机 Windows 管理接口（CIM/WMI）
- 顶部可切换到 **iPhone 14 Pro Max**（也可直接打开 `#iphone`）：同样分五步拆开，可换四种配色，“翻面”查看背面镜头。手机放大 2.5 倍显示，参数来自 Apple 公开规格，模型代码在 `phone.js`

## 更新数据

换了硬件或想刷新数据时，在本目录运行：

```powershell
pwsh -File collect-specs.ps1
git commit -am "更新配置数据"
git push
```

推送后 GitHub Pages 会在一两分钟内更新。脚本默认不写入分区卷标；加 `-IncludeVolumeLabels` 才会保留。

## 本地预览

```powershell
node serve.mjs
```

然后打开 http://localhost:5179 。three.js 和字体从 CDN 加载，需要联网。
