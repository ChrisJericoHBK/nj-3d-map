# 金陵飞鸟图鉴 · 南京三维地图

南京 11 区三维地图（WebGL2，离线可用），含地铁线路/站区、景点目录、手机游览入口。

静态站点，任意静态托管可直接部署。

## 许可证

本项目原创的网页程序、游览与角色控制代码、建模和打包脚本采用 MIT 许可证。分发这些代码或其实质部分时，请保留版权声明和许可文本。[MIT 许可证](LICENSE)

地图数据、影像、照片及第三方组件各自保留原许可。即使数据打包在 `.js` 文件或三维模型中，复用其中的数据时也应遵循对应的来源条款。

| 内容 | 适用许可与出处 |
| --- | --- |
| 市界、道路、站口坐标、建筑轮廓及衍生数据库 | © OpenStreetMap contributors。Overture Maps Foundation 的建筑数据及上游来源另有署名。公开分发这些衍生数据库时按 ODbL 1.0 署名并同许可共享。[OSM](https://www.openstreetmap.org/copyright) · [Overture 建筑数据](https://docs.overturemaps.org/attribution/#buildings) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| 卫星贴图、地类、建筑高度和地形 | ESA WorldCover、欧盟 JRC GHSL 按 CC BY 4.0 使用。Copernicus DEM GLO-30 适用其产品许可。数据年份、裁剪处理和完整署名见[数据与建模说明](https://chrisjericohbk.github.io/nj-3d-map/sources/资料索引.html)。 |
| 地铁站口照片 | 缩略图经过缩放和 JPEG 压缩，每张保留原作者及原作许可。可用 `web/metro/photos/` 中的文件名在两份记录的 `local` 字段查询作者、原图和许可链接。[站口实拍署名页](https://chrisjericohbk.github.io/nj-3d-map/sources/南京地铁.html) · [引用照片记录](data/metro/referenced-photos.json) · [补充照片记录](data/metro/commons.json) |
| 渲染库和字体 | Three.js 按其作者的 MIT 许可证分发。Noto Sans SC 字体子集按 SIL Open Font License 1.1 分发。[Three.js 许可](sources/three-LICENSE.txt) · [字体许可](data/poi-font/OFL.txt) |
