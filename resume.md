---
layout: resume
title: 个人简历
permalink: /resume.html
---

# 梁瑞

---

**大数据平台开发&运维**

广州 ｜ [18702090093](tel:18702090093) ｜ [liangrui_1988@126.com](mailto:liangrui_1988@126.com) ｜ [技术博客](https://liangrui198.github.io/)（https://liangrui198.github.io/）

## 个人简介

---
8 年大数据平台开发与运维经验，长期负责千节点级 Hadoop 平台的稳定性保障、容量治理、故障排查与性能优化，参与维护 1,500+ 节点、100 PB 级平台。熟悉 HDFS/YARN 运维及源码分析，能够结合服务指标和硬件 I/O、网络、CPU、内存等指标定位问题，并具备跨版本补丁移植、跨机房迁移和监控告警建设经验。通过冷数据分层归档、压缩格式优化与 HDFS 纠删码（EC）累计减少约 20 PB 存储占用，并推动基于 cgroups 的 YARN 内存弹性治理落地；同时将 AI Agent 和自定义 Skill 用于日常开发运维，辅助 Spark 作业诊断与优化。

## 专业技能

---

- **大数据平台：**Hadoop（HDFS、YARN）、Hive、Spark、Kafka、Delta Lake、ZooKeeper、Ambari、MinIO、Trio、Ranger、kerberos。
- **平台工程：**HDFS 联邦与高可用、容量治理、多业务资源分配、故障排查、补丁升级、Spark 作业诊断、监控告警、Linux 集群自动化部署。
- **运维监控与性能优化：**熟悉大数据平台服务指标体系，具备结合硬件 I/O、网络、CPU、内存等指标开展监控告警、故障定位与性能优化的实战经验；熟练使用 Prometheus、Cortex、Grafana，并具备 Ansible 自动化运维实践。
- **数据仓库：**具备数仓建模与 ETL 开发实践经验，熟悉 ODS、DWD、DWS、ADS 分层及常见数据加工流程；目前工作重心在大数据平台架构与运维，数仓开发不是近期主要职责。
- **容器应用：**熟悉容器环境部署，了解k8s运行原理机制。
- **对象存储：**对象存储的应用，百度bos,阿里oss对接，安装MinIO、RustFS集群测试调研。
- **AI 应用：**将 AI Agent 用于日常大数据开发与运维，开发自定义 Skill 接入 AI 工具，诊断优化相关作业。
- **开发语言：**Java、Scala、Python、Shell。

## 工作经历

---

### 百度（YY直播）｜大数据平台开发和运维

*2021.03–至今*

- **平台稳定性：** 负责 1,500+ 节点 Hadoop 集群的日常运行与生产故障处理，完善 HDFS/YARN 指标监控和告警，处理 Spark 作业异常与资源调度问题,Trio集群维护。离线平台服务可用性达 99.9%。
- **存储降本：** 针对冷数据存储成本高的问题，推动分层归档、压缩格式优化及 HDFS 纠删码（EC）落地，累计减少 20 PB+ 存储占用；同时编写自动化脚本治理历史数据，并定期合并小文件，降低 NameNode 元数据管理压力。
- **YARN 资源利用：** 将新版本弹性内存管理相关补丁移植到 Hadoop 3.1.1，基于 cgroups 监控容器实际内存用量；在节点有余量时允许容器弹性使用内存，并支持按节点情况调整内存超配比例，实现集群超配内存15%。
- **HDFS 联邦扩容：** 在不重启既有 HDFS 服务的情况下扩容 4 个联邦集群；编写 Ambari 插件统一管理 6 个联邦集群，支持 HA NameNode 扩展至 3 个实例。
- **源码排障与升级：** 完成 HDFS/YARN 100+ 项补丁升级，修复 DataNode 全量块汇报卡顿；定位 JDK 8 CodeCache 相关问题，改善 YARN 调度与容器启动延迟；修改 Ranger 源码，解决并发写入权限策略时 API 卡顿的问题。
- **服务器迁移：** 完成跨机房服务器迁移，1000+服务节点退役和上线规划，确保服务平滑过渡。
- **计算引擎优化：** 搭建作业诊断系统compass平台，对存在问题的saprk作业进行分类，如数据倾斜、task长尾、大表扫描、内存溢出、运行失败等问题优化，也结合了内部AI工具集成Skill读取spark执行事件日志，分析执行计化来辅助优化。




### 餐道信息技术有限公司｜大数据开发

*2018.08–2021.02*

- 基于 Ambari/HDP 搭建并维护 20+ 台服务器的大数据集群，日处理约 1 亿条记录，HDFS 数据规模约 500 TB。
- 使用 Kafka、Spark Structured Streaming 将数据接入 Hive ODS 层；开发 MongoDB 批量入仓和 MySQL 到 Delta Lake 的增量更新链路。
- 负责数据仓库 DW/DM 层开发，交付商家对账、BI 报表及准实时大屏的数据链路，支持老乡鸡、吉野家等商家。
- 应用技术hdfs、yarn、hive、spark、ZooKeeper、presto、azkaban

### 阿里游戏｜高级 Java 工程师

*2016.08–2018.08*

- 参与游戏数据平台技术选型、搭建和维护，使用 Flume、Kafka、HDFS、HBase 和 XXL-JOB 支撑日志采集、存储与离线任务调度。高峰期日处理日志过亿条，每日新增数据百 GB 级。
- 开发游戏分析与运营系统，支持用户活跃、留存、流失、充值等指标分析及新游戏接入。
- 应用技术flume、kafka、Kafka Streams、postgresql、hdfs、HBase、Apache Phoenix、springBoot、nginx、redis

### 广州酷狗计算机科技有限公司｜Java 后端开发

*2012–2016.08*

- 负责酷狗音乐 App 唱模块的后端接口开发与维护，交付约歌、K歌大赛、Web分享、歌词维护、优质用户筛选、及试听等功能；编写 Python 部署运维脚本。
- 应用技术springMVC、myBatis、mysql、redis、ssdb、git、nginx、nsq、cdn

## 教育经历

---

- **北京邮电大学｜本科** — 计算机科学与技术，2019–2024
- **广东工业大学｜大专** — 计算机应用技术，2015–2017
- **北大青鸟    ｜技校** — 软件工程，2011-2012
- **襄樊一中    ｜高中** — 软件工程，2004-2007