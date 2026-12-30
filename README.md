# GraphicsJob · 图形职业地图

上海、南京图形与 GPU 相关社会招聘的公开信息索引。静态网站可通过 GitHub Pages 访问，无后端、无用户数据。数据库只收录公开职业信息，不包含私人申请状态、简历或联系方式。

## 数据

- `data/companies.json` 是公司名录，数组元素字段：
  - 必填：`id`（稳定唯一）、`name`、`category`、`city`（上海/南京字符串数组）、`tier`、`tierReason`、`checkedAt`（ISO 日期）、`evidence`（[{label,url,date?}]）
  - 可选：`englishName, website, careerUrl, salary, overtime, benefits, difficulty, status, notes`。状态描述为已核实/待核实/暂无符合岗位等明确文字。未知公司待遇不推断。
- `data/jobs.json` 是岗位数组：
  - 必填：`id, companyId, title, city, direction, seniority, salary, status, sourceType, sourceUrl, checkedAt`。city 为上海或南京（可以数组），`status` 为在招/待核实/已下架；`sourceType` 为官方/第三方；`salary` 为原始薪资描述或未披露。
  - 可选：`salaryType, requirements, benefits, sourceLabel, postedAt, notes, evidence, jd, workplace`。不要无依据估算年包或招募状态。
- 更新规则：岗位以官方链接或明确第三方发布链接为证据，保留稳定 ID 和首次出现历史。短时无法访问不等于下架，只有明确证据才能标记已下架。重复招聘页面按公司职位 ID、城市去重。未经核实的入口仅进公司名录或标为待核实岗位，不计在招。
- 本地查看：运行 `python3 -m http.server 8000` 后访问 http://localhost:8000/；校验数据运行 `node scripts/validate.mjs`。

- `jd`：`responsibilities, qualifications, preferred` 字符串数组；`completeness`、`sourceUrl`、`linkLabel`、`checkedAt`；已知官方直达链接可另填 `officialUrl, officialLabel`。按公开原文提炼职责、门槛和优先项，勿臆造或整段复制；动态页/摘要不完整应明确标注。多岗位共用官方列表时标注列表并按岗位名检索。
- `workplace`：`location, precision, sourceUrl`。工作城市必须可核验，只有JD明确的区域/楼栋才作岗位地址；公司联系地址、历史职位地址须区分并声明不能视为当前工位。其他注明未披露门牌。

## 公司独立介绍

- `data/companies.json` 中 `profile` 为公司介绍：`basic, founders, products, history, business, competition, outlook, compensation, recommendation`（字符串或字符串数组）；`sources` 为 `[{label,url,date?}]`；`updatedAt` 为复核日期；`evidenceNote` 说明证据限制。公司发展、技术方向及是否值得去须明确属于分析判断；薪资应标明具体职位、时效、单位、税前与否（如披露），无证据不估算。
- 公司详情直接链接 `#company/<companyId>`，独立岗位链接 `#job/<jobId>`。新公司同步补齐九栏；公开信息不足的字段保留待核验，不虚构。保留筛选和返回位置，不将历史职位薪资当当前公司薪资。

### 公开来源链接安全

招聘网站若使用带 App ID、AppSecret、access token 或 API Key 的跳转 URL，请保存官方招聘入口，而非带应用标识、签名或凭证的完整参数链接。公开数据提交前运行 `node scripts/validate.mjs`；校验失败时移除敏感参数并保留可核验的官方入口，不要关闭密钥扫描。
