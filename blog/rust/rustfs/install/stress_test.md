---
layout: default
title:  rustfs install
author: liangrui
description: "rustfs build and install" 
keywords: rustfs  build
date: 2026-07-20
---


# rustFS和HDFS的压测
主要是想看tensorFlow在rustFS和HDFS上的性能差异。 
环境:ubuntu22.04


## 环境安装
```shell
# pip安装tensorflow和tensorboard-plugin-profile
apt-get install python3-pip

pip install tensorflow==2.16.1
sudo pip install tensorboard-plugin-profile==2.16.0
pip install  tensorflow-io boto3 


# 查看版本
python3 -c "import tensorflow as tf; print('TF:', tf.__version__)"
python3 -c "import tensorflow_io as tfio; print('TF-IO:', tfio.__version__)"


```

## 压测数据逻辑
/data1/test_data/tianmu 包含所有子目录，一共有144.5 G 和137891个文件，分别上传到hdfs和rustfs。 
```shell
find tianmu/ -type f | wc -l
137891
145G    tianmu
```

## 测试写

###  Write RustFs压测
#### tensorFlow IO
读本地/data1/test_data/tianmu目录写rustfs     
<details class="code-collapse" markdown="1">
<summary>RustFS 写入压测 Python 代码（默认收起，点击展开）</summary>

```python
import glob
import os
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

# ================= 配置区域 =================
LOCAL_SRC_DIR = "/data1/test_data/tianmu"  # 本地真实小文件目录
TARGET_BASE_PATH = "s3://benchmark-bucket/tianmu_tf_raw"
AWS_ACCESS_KEY_ID = "accessrustfsadmin"
AWS_SECRET_ACCESS_KEY = "secretrustfsadmin"
S3_ENDPOINT = "rust-work.yy.com"
CONCURRENCY = 32  # 并发线程数（可根据需要调整为 16, 32, 64）
# ============================================

# TensorFlow S3 filesystem 依赖在导入时读取环境变量。
os.environ["S3_ENDPOINT"] = S3_ENDPOINT
os.environ["AWS_ACCESS_KEY_ID"] = AWS_ACCESS_KEY_ID
os.environ["AWS_SECRET_ACCESS_KEY"] = AWS_SECRET_ACCESS_KEY
os.environ["S3_USE_HTTPS"] = "0"

import tensorflow as tf  # noqa: E402
import tensorflow_io as tfio  # noqa: E402,F401


def upload_single_file(local_path):
    """使用 TensorFlow 原生 API 读取本地文件并写入 S3。"""
    relative_path = os.path.relpath(local_path, LOCAL_SRC_DIR)
    target_path = os.path.join(TARGET_BASE_PATH, relative_path)

    file_size = os.path.getsize(local_path)
    file_content = tf.io.read_file(local_path)
    tf.io.write_file(target_path, file_content)
    return file_size


def run_tf_benchmark():
    print(f"🔍 正在扫描本地目录: {LOCAL_SRC_DIR}...")
    all_files = [f for f in glob.glob(f"{LOCAL_SRC_DIR}/**/*", recursive=True) if os.path.isfile(f)]
    total_files = len(all_files)
    total_bytes = sum(os.path.getsize(f) for f in all_files)

    print(f"✅ 扫描完成！共计 {total_files} 个文件，总体积: {total_bytes / (1024**3):.2f} GB")
    print(f"🚀 开始 TensorFlow 纯净并发写 S3 压测 (目标: {TARGET_BASE_PATH} | 并发数: {CONCURRENCY})...")

    start_time = time.time()
    completed_files = 0
    uploaded_bytes = 0
    failed_files = 0

    with ThreadPoolExecutor(max_workers=CONCURRENCY) as executor:
        future_to_file = {executor.submit(upload_single_file, fp): fp for fp in all_files}

        for future in as_completed(future_to_file):
            try:
                file_size = future.result()
                uploaded_bytes += file_size
                completed_files += 1
            except Exception as e:
                failed_files += 1
                completed_files += 1
                if failed_files <= 5:
                    print(f"⚠️ 上传失败: {future_to_file[future]} -> {e}")

            if completed_files % 5000 == 0 or completed_files == total_files:
                elapsed = time.time() - start_time
                rps = completed_files / elapsed
                mbps = (uploaded_bytes / (1024**2)) / elapsed
                print(
                    f" 进度: [{completed_files}/{total_files}] | 失败: {failed_files} | "
                    f"实时 RPS: {rps:.1f} req/s | 吞吐: {mbps:.2f} MB/s"
                )

    total_time = time.time() - start_time
    avg_rps = total_files / total_time
    avg_mbps = (total_bytes / (1024**2)) / total_time

    print("=" * 60)
    print("🎉 TensorFlow 纯净小文件压测完成！")
    print(f"⏱️ 总耗时     : {total_time:.2f} 秒")
    print(f"⚡ 平均 QPS/RPS: {avg_rps:.2f} 文件/秒")
    print(f"🚀 平均吞吐   : {avg_mbps:.2f} MB/s")
    print(f"❌ 失败文件数 : {failed_files}")
    print("=" * 60)


if __name__ == "__main__":
    run_tf_benchmark()

```
</details>
output:

```log
root@test-rustfs-5:/home/liangrui06/stress# python3 tf_raw_small_files_benchmark.py 
2026-08-05 10:31:24.460306: I external/local_tsl/tsl/cuda/cudart_stub.cc:32] Could not find cuda drivers on your machine, GPU will not be used.
2026-08-05 10:31:24.630966: I external/local_tsl/tsl/cuda/cudart_stub.cc:32] Could not find cuda drivers on your machine, GPU will not be used.
2026-08-05 10:31:25.308257: I tensorflow/core/platform/cpu_feature_guard.cc:210] This TensorFlow binary is optimized to use available CPU instructions in performance-critical operations.
To enable the following instructions: AVX2 AVX512F FMA, in other operations, rebuild TensorFlow with the appropriate compiler flags.
2026-08-05 10:31:27.273136: W tensorflow/compiler/tf2tensorrt/utils/py_utils.cc:38] TF-TRT Warning: Could not find TensorRT
🔍 正在扫描本地目录: /data1/test_data/tianmu...
✅ 扫描完成！共计 137891 个文件，总体积: 144.52 GB
🚀 开始 TensorFlow 纯净并发写 S3 压测 (目标: s3://benchmark-bucket/tianmu_tf_raw | 并发数: 32)...

 进度: [5000/137891] | 失败: 0 | 实时 RPS: 7.2 req/s | 吞吐: 154.19 MB/s
 进度: [10000/137891] | 失败: 0 | 实时 RPS: 13.3 req/s | 吞吐: 142.59 MB/s
 进度: [15000/137891] | 失败: 0 | 实时 RPS: 18.5 req/s | 吞吐: 132.66 MB/s
 进度: [20000/137891] | 失败: 0 | 实时 RPS: 23.0 req/s | 吞吐: 124.03 MB/s
 进度: [25000/137891] | 失败: 0 | 实时 RPS: 26.9 req/s | 吞吐: 116.34 MB/s
 进度: [30000/137891] | 失败: 0 | 实时 RPS: 30.3 req/s | 吞吐: 109.66 MB/s
 进度: [35000/137891] | 失败: 0 | 实时 RPS: 33.4 req/s | 吞吐: 103.76 MB/s
 进度: [40000/137891] | 失败: 0 | 实时 RPS: 36.2 req/s | 吞吐: 98.51 MB/s
 进度: [45000/137891] | 失败: 0 | 实时 RPS: 38.6 req/s | 吞吐: 93.74 MB/s
 进度: [50000/137891] | 失败: 0 | 实时 RPS: 40.9 req/s | 吞吐: 89.46 MB/s
 进度: [55000/137891] | 失败: 0 | 实时 RPS: 43.0 req/s | 吞吐: 85.57 MB/s
 进度: [60000/137891] | 失败: 0 | 实时 RPS: 44.8 req/s | 吞吐: 82.02 MB/s
 进度: [65000/137891] | 失败: 0 | 实时 RPS: 46.6 req/s | 吞吐: 78.77 MB/s
 进度: [70000/137891] | 失败: 0 | 实时 RPS: 48.1 req/s | 吞吐: 75.65 MB/s
 进度: [75000/137891] | 失败: 0 | 实时 RPS: 49.5 req/s | 吞吐: 72.83 MB/s
 进度: [80000/137891] | 失败: 0 | 实时 RPS: 50.8 req/s | 吞吐: 70.20 MB/s
 进度: [85000/137891] | 失败: 0 | 实时 RPS: 52.1 req/s | 吞吐: 67.82 MB/s
 进度: [90000/137891] | 失败: 0 | 实时 RPS: 53.3 req/s | 吞吐: 65.60 MB/s
 进度: [95000/137891] | 失败: 0 | 实时 RPS: 54.4 req/s | 吞吐: 63.53 MB/s
 进度: [100000/137891] | 失败: 0 | 实时 RPS: 55.1 req/s | 吞吐: 61.40 MB/s
 进度: [105000/137891] | 失败: 0 | 实时 RPS: 55.7 req/s | 吞吐: 59.59 MB/s
 进度: [110000/137891] | 失败: 0 | 实时 RPS: 56.2 req/s | 吞吐: 57.92 MB/s
 进度: [115000/137891] | 失败: 0 | 实时 RPS: 56.6 req/s | 吞吐: 56.34 MB/s
 进度: [120000/137891] | 失败: 0 | 实时 RPS: 56.3 req/s | 吞吐: 56.50 MB/s
 进度: [125000/137891] | 失败: 0 | 实时 RPS: 55.9 req/s | 吞吐: 57.16 MB/s
 进度: [130000/137891] | 失败: 0 | 实时 RPS: 55.4 req/s | 吞吐: 58.03 MB/s
 进度: [135000/137891] | 失败: 0 | 实时 RPS: 55.0 req/s | 吞吐: 58.55 MB/s
 进度: [137891/137891] | 失败: 0 | 实时 RPS: 54.8 req/s | 吞吐: 58.86 MB/s
============================================================
🎉 TensorFlow 纯净小文件压测完成！
⏱️ 总耗时     : 2514.38 秒
⚡ 平均 QPS/RPS: 54.84 文件/秒
🚀 平均吞吐   : 58.86 MB/s
❌ 失败文件数 : 0
============================================================
pure virtual method called
terminate called without an active exception
Aborted
```

#### boto3 AWS_S3工具
读本地/data1/test_data/tianmu目录写rustfs   

<details class="code-collapse" markdown="1">
<summary>RustFS 写入压测 Python 代码（默认收起，点击展开）</summary>

```python
import os
import glob
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
import boto3
from botocore.config import Config

# ================= 配置区域 =================
LOCAL_SRC_DIR = "/data1/test_data/tianmu"     # 本地真实小文件目录
S3_ENDPOINT = "http://rust-work.yy.com"       # RustFS 地址
AWS_ACCESS_KEY_ID = "accessrustfsadmin"
AWS_SECRET_ACCESS_KEY = "secretrustfsadmin"
BUCKET_NAME = "benchmark-bucket"
TARGET_PREFIX = "tianmu_boto3_raw"
CONCURRENCY = 32                              # 并发线程数（可根据需要调整为 16, 32, 64）
# ============================================

s3_config = Config(
    max_pool_connections=CONCURRENCY * 2,
    connect_timeout=10,
    read_timeout=120,
    retries={'max_attempts': 3, 'mode': 'standard'}
)

s3_client = boto3.client(
    's3',
    endpoint_url=S3_ENDPOINT,
    aws_access_key_id=AWS_ACCESS_KEY_ID,
    aws_secret_access_key=AWS_SECRET_ACCESS_KEY,
    config=s3_config
)

def upload_single_file(local_path):
    """单文件纯净 PUT 上传函数"""
    relative_path = os.path.relpath(local_path, LOCAL_SRC_DIR)
    s3_key = f"{TARGET_PREFIX}/{relative_path}"
    
    file_size = os.path.getsize(local_path)
    with open(local_path, 'rb') as f:
        s3_client.put_object(
            Bucket=BUCKET_NAME,
            Key=s3_key,
            Body=f
        )
    return file_size

def run_boto3_benchmark():
    print(f"🔍 正在扫描本地目录: {LOCAL_SRC_DIR}...")
    all_files = [f for f in glob.glob(f"{LOCAL_SRC_DIR}/**/*", recursive=True) if os.path.isfile(f)]
    total_files = len(all_files)
    total_bytes = sum(os.path.getsize(f) for f in all_files)
    
    print(f"✅ 扫描完成！共计 {total_files} 个文件，总体积: {total_bytes / (1024**3):.2f} GB")
    print(f"🚀 开始 Boto3 纯净并发 PUT 压测 (目标 Bucket: {BUCKET_NAME} | 并发数: {CONCURRENCY})...")

    start_time = time.time()
    completed_files = 0
    uploaded_bytes = 0
    failed_files = 0

    with ThreadPoolExecutor(max_workers=CONCURRENCY) as executor:
        future_to_file = {executor.submit(upload_single_file, fp): fp for fp in all_files}
        
        for future in as_completed(future_to_file):
            try:
                file_size = future.result()
                uploaded_bytes += file_size
                completed_files += 1
            except Exception as e:
                failed_files += 1
                completed_files += 1
                if failed_files <= 5:  # 仅打印前 5 个错误避免刷屏
                    print(f"⚠️ 上传失败: {future_to_file[future]} -> {e}")

            if completed_files % 5000 == 0 or completed_files == total_files:
                elapsed = time.time() - start_time
                rps = completed_files / elapsed
                mbps = (uploaded_bytes / (1024**2)) / elapsed
                print(f" 进度: [{completed_files}/{total_files}] | 失败: {failed_files} | 实时 RPS: {rps:.1f} req/s | 吞吐: {mbps:.2f} MB/s")

    total_time = time.time() - start_time
    avg_rps = total_files / total_time
    avg_mbps = (total_bytes / (1024**2)) / total_time

    print("=" * 60)
    print(f"🎉 Boto3 纯净小文件压测完成！")
    print(f"⏱️ 总耗时     : {total_time:.2f} 秒")
    print(f"⚡ 平均 QPS/RPS: {avg_rps:.2f} 文件/秒")
    print(f"🚀 平均吞吐   : {avg_mbps:.2f} MB/s")
    print(f"❌ 失败文件数 : {failed_files}")
    print("=" * 60)

if __name__ == "__main__":
    run_boto3_benchmark()
```
</details>

output:
```log
root@test-rustfs-5:/home/liangrui06/stress# python3 boto3_raw_small_files_benchmark.py 
🔍 正在扫描本地目录: /data1/test_data/tianmu...
✅ 扫描完成！共计 137891 个文件，总体积: 144.52 GB
🚀 开始 Boto3 纯净并发 PUT 压测 (目标 Bucket: benchmark-bucket | 并发数: 32)...
 进度: [5000/137891] | 失败: 0 | 实时 RPS: 6.1 req/s | 吞吐: 131.94 MB/s
 进度: [10000/137891] | 失败: 0 | 实时 RPS: 11.7 req/s | 吞吐: 125.87 MB/s
 进度: [15000/137891] | 失败: 0 | 实时 RPS: 16.7 req/s | 吞吐: 120.26 MB/s
 进度: [20000/137891] | 失败: 0 | 实时 RPS: 21.3 req/s | 吞吐: 115.17 MB/s
 进度: [25000/137891] | 失败: 0 | 实时 RPS: 25.5 req/s | 吞吐: 110.51 MB/s
 进度: [30000/137891] | 失败: 0 | 实时 RPS: 29.4 req/s | 吞吐: 106.25 MB/s
 进度: [35000/137891] | 失败: 0 | 实时 RPS: 32.9 req/s | 吞吐: 102.31 MB/s
 进度: [40000/137891] | 失败: 0 | 实时 RPS: 36.2 req/s | 吞吐: 98.67 MB/s
 进度: [45000/137891] | 失败: 0 | 实时 RPS: 39.3 req/s | 吞吐: 95.34 MB/s
 进度: [50000/137891] | 失败: 0 | 实时 RPS: 42.2 req/s | 吞吐: 92.23 MB/s
 进度: [55000/137891] | 失败: 0 | 实时 RPS: 44.8 req/s | 吞吐: 89.34 MB/s
 进度: [60000/137891] | 失败: 0 | 实时 RPS: 47.4 req/s | 吞吐: 86.65 MB/s
 进度: [65000/137891] | 失败: 0 | 实时 RPS: 49.7 req/s | 吞吐: 84.12 MB/s
 进度: [70000/137891] | 失败: 0 | 实时 RPS: 52.0 req/s | 吞吐: 81.75 MB/s
 进度: [75000/137891] | 失败: 0 | 实时 RPS: 54.1 req/s | 吞吐: 79.52 MB/s
 进度: [80000/137891] | 失败: 0 | 实时 RPS: 56.1 req/s | 吞吐: 77.39 MB/s
 进度: [85000/137891] | 失败: 0 | 实时 RPS: 57.9 req/s | 吞吐: 75.40 MB/s
 进度: [90000/137891] | 失败: 0 | 实时 RPS: 59.7 req/s | 吞吐: 73.52 MB/s
 进度: [95000/137891] | 失败: 0 | 实时 RPS: 61.4 req/s | 吞吐: 71.73 MB/s
 进度: [100000/137891] | 失败: 0 | 实时 RPS: 63.0 req/s | 吞吐: 70.12 MB/s
 进度: [105000/137891] | 失败: 0 | 实时 RPS: 64.2 req/s | 吞吐: 68.73 MB/s
 进度: [110000/137891] | 失败: 0 | 实时 RPS: 65.4 req/s | 吞吐: 67.44 MB/s
 进度: [115000/137891] | 失败: 0 | 实时 RPS: 66.5 req/s | 吞吐: 66.20 MB/s
 进度: [120000/137891] | 失败: 0 | 实时 RPS: 66.3 req/s | 吞吐: 66.48 MB/s
 进度: [125000/137891] | 失败: 0 | 实时 RPS: 65.8 req/s | 吞吐: 67.26 MB/s
 进度: [130000/137891] | 失败: 0 | 实时 RPS: 65.2 req/s | 吞吐: 68.29 MB/s
 进度: [135000/137891] | 失败: 0 | 实时 RPS: 64.8 req/s | 吞吐: 68.87 MB/s
 进度: [137891/137891] | 失败: 0 | 实时 RPS: 64.5 req/s | 吞吐: 69.27 MB/s
============================================================
🎉 Boto3 纯净小文件压测完成！
⏱️ 总耗时     : 2136.28 秒
⚡ 平均 QPS/RPS: 64.55 文件/秒
🚀 平均吞吐   : 69.27 MB/s
❌ 失败文件数 : 0

```

#### 测试总结  

TensorFlow IO 每分钟http请求总数在18k左右，服务端有大量http_transport_failed，但最终于可能是重试全部上传成功。  
![alt text](images/08-image.png)  
boto3 每分钟http请求总数是7k左右，没有异常，正常上传完成。  
![alt text](images/09-image.png)  

**总结对照**

| 维度 | boto3 (S3 原生 API) | TensorFlow (s3:// 文件系统抽象) |
| --- | --- | --- |
| 定位 | 对象存储客户端 | 伪装成 POSIX 磁盘的 S3 桥接驱动 |
| 设计逻辑 | 键值对模型：直接把 key 和 data 给 S3，由 S3 200 OK 担保 | 文件树模型：必须模拟目录树、路径检查、文件状态检查 |
| 写文件过程 | PUT -> 收到 200 OK 即成功 (1 次 HTTP) | HEAD/LIST 探测 -> PUT 临时文件 -> HEAD 校验 -> COPY/DELETE (2~4 次 HTTP) |
| 开销与 QPS | HTTP 请求极少，网络和磁盘吞吐高 | 产生的 HTTP 请求数急剧膨胀，容易造成服务端 HTTP 连接池和限流压力 |



### 测试tensorFlow Write HDFS
环境安装：
```shell
apt-get install openjdk-8-jre

```
tensorFlow 读写hdfs的配置,最后是放到/etc/profile.d/tensorflow_hdfs.sh中，然后执行source /etc/profile.d/tensorflow_hdfs.sh  

```shell
# java 环境变量配置
export JAVA_HOME=//usr/lib/jvm/java-8-openjdk-amd64
export PATH=$JAVA_HOME/bin:$PATH

# 1. 确保指定 Hadoop 安装根路径（如果你的 Hadoop 在 /usr/local/hadoop）
export HADOOP_HOME=/usr/local/hadoop
export PATH=$HADOOP_HOME/bin:$PATH

# 2. 补全原生 C 库路径（包含 libhdfs.so）+ Java libjvm.so
JAVA_LIBJVM_DIR=$(dirname $(find $JAVA_HOME/ -name "libjvm.so" 2>/dev/null | head -n 1))
HADOOP_NATIVE_DIR=$HADOOP_HOME/lib/native

export LD_LIBRARY_PATH=$HADOOP_NATIVE_DIR:$JAVA_LIBJVM_DIR:$LD_LIBRARY_PATH

# 3. 将 Hadoop 配置文件目录（core-site.xml, hdfs-site.xml 所在的目录）强制插入 CLASSPATH 最前面
#  注意：如果你的配置文件在 /etc/hadoop/conf，请改为 /etc/hadoop/conf
HADOOP_CONF_DIR=${HADOOP_CONF_DIR:-/etc/hadoop/conf}
export CLASSPATH=$HADOOP_CONF_DIR:$(hadoop classpath --glob)

# 4. 显式指定 Kerberos 认证
export HADOOP_SECURITY_AUTHENTICATION="kerberos"
```

#### 测试代码
python 代码  
<details class="code-collapse" markdown="1">
<summary>HDFS 写入压测 Python 代码（默认收起，点击展开）</summary>

```python
import glob
import os
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

# ================= 配置区域 =================
LOCAL_SRC_DIR = "/data1/test_data/tianmu"  # 本地真实小文件目录

# HDFS 配置
HDFS_NAMENODE = "hdfs://yycluster01"
HDFS_BASE_DIR = f"{HDFS_NAMENODE}/tmp/tensorflow_bench"

KEYTAB_FILE = "/home/liangrui06/test-hiido2.keytab"
PRINCIPAL = "test-hiido2@TESTCLUSTER.COM"

CONCURRENCY = 32  # 并发线程数（与 RustFS 压测保持一致）
# ============================================


def setup_hadoop_env():
    """配置 TensorFlow HDFS 文件系统所需的 CLASSPATH 与 LD_LIBRARY_PATH。"""
    # 尝试自动定位 hadoop 可执行文件并获取 classpath
    if "CLASSPATH" not in os.environ:
        try:
            res = subprocess.run("hadoop classpath --glob", shell=True, capture_output=True, text=True)
            if res.returncode == 0 and res.stdout.strip():
                os.environ["CLASSPATH"] = res.stdout.strip()
                print("✅ 自动获取并配置 HADOOP CLASSPATH 成功。")
        except Exception as e:
            print(f"⚠️ 无法自动获取 hadoop classpath: {e}")

    # 尝试补充 JAVA_HOME 相关的 libjvm.so
    java_home = os.environ.get("JAVA_HOME")
    if java_home:
        jvm_paths = [
            os.path.join(java_home, "jre/lib/amd64/server"),
            os.path.join(java_home, "lib/server"),
        ]
        for jvm_path in jvm_paths:
            if os.path.exists(jvm_path):
                current_ld = os.environ.get("LD_LIBRARY_PATH", "")
                if jvm_path not in current_ld:
                    os.environ["LD_LIBRARY_PATH"] = f"{jvm_path}:{current_ld}"
                    print(f"✅ 自动注入 libjvm 路径到 LD_LIBRARY_PATH: {jvm_path}")
                break


def do_kinit():
    """在脚本启动前使用 keytab 进行 Kerberos 认证。"""
    if os.path.exists(KEYTAB_FILE):
        print(f"🔑 正在使用 Keytab 进行 Kerberos 认证: {PRINCIPAL}...")
        cmd = f"kinit -kt {KEYTAB_FILE} {PRINCIPAL}"
        res = subprocess.run(cmd, shell=True, capture_output=True, text=True)
        if res.returncode == 0:
            print("✅ Kerberos 认证成功！")
        else:
            print(f"⚠️ Kerberos 认证 Warning/Error: {res.stderr.strip()}")
    else:
        print(f"⚠️ 未找到 Keytab 文件: {KEYTAB_FILE}，将尝试直接依赖当前环境的 kinit 票据。")


# 设置环境与 Kerberos 认证
setup_hadoop_env()
do_kinit()

import tensorflow as tf  # noqa: E402
import tensorflow_io as tfio  # noqa: E402,F401


def upload_single_file(local_path):
    """使用 TensorFlow 原生 API 读取本地文件并写入 HDFS。"""
    relative_path = os.path.relpath(local_path, LOCAL_SRC_DIR)
    target_path = os.path.join(HDFS_BASE_DIR, relative_path)

    file_size = os.path.getsize(local_path)
    file_content = tf.io.read_file(local_path)
    tf.io.write_file(target_path, file_content)
    return file_size


def run_tf_hdfs_benchmark():
    print(f"🔍 正在扫描本地目录: {LOCAL_SRC_DIR}...")
    all_files = [f for f in glob.glob(f"{LOCAL_SRC_DIR}/**/*", recursive=True) if os.path.isfile(f)]
    total_files = len(all_files)
    total_bytes = sum(os.path.getsize(f) for f in all_files)

    print(f"✅ 扫描完成！共计 {total_files} 个文件，总体积: {total_bytes / (1024**3):.2f} GB")
    print(f"🚀 开始 TensorFlow 纯净并发写 HDFS 压测 (目标: {HDFS_BASE_DIR} | 并发数: {CONCURRENCY})...")

    start_time = time.time()
    completed_files = 0
    uploaded_bytes = 0
    failed_files = 0

    with ThreadPoolExecutor(max_workers=CONCURRENCY) as executor:
        future_to_file = {executor.submit(upload_single_file, fp): fp for fp in all_files}

        for future in as_completed(future_to_file):
            try:
                file_size = future.result()
                uploaded_bytes += file_size
                completed_files += 1
            except Exception as e:
                failed_files += 1
                completed_files += 1
                if failed_files <= 5:
                    print(f"⚠️ 上传失败: {future_to_file[future]} -> {e}")

            if completed_files % 5000 == 0 or completed_files == total_files:
                elapsed = time.time() - start_time
                rps = completed_files / elapsed
                mbps = (uploaded_bytes / (1024**2)) / elapsed
                print(
                    f" 进度: [{completed_files}/{total_files}] | 失败: {failed_files} | "
                    f"实时 RPS: {rps:.1f} req/s | 吞吐: {mbps:.2f} MB/s"
                )

    total_time = time.time() - start_time
    avg_rps = total_files / total_time
    avg_mbps = (total_bytes / (1024**2)) / total_time

    print("=" * 60)
    print("🎉 TensorFlow 纯净小文件 HDFS 压测完成！")
    print(f"⏱️ 总耗时     : {total_time:.2f} 秒")
    print(f"⚡ 平均 QPS/RPS: {avg_rps:.2f} 文件/秒")
    print(f"🚀 平均吞吐   : {avg_mbps:.2f} MB/s")
    print(f"❌ 失败文件数 : {failed_files}")
    print("=" * 60)


if __name__ == "__main__":
    run_tf_hdfs_benchmark()

``` 
</details>


运行输出:   
```shell  
python3 tf_hdfs_small_files_benchmark.py 
🔑 正在使用 Keytab 进行 Kerberos 认证: test-hiido2@TESTCLUSTER.COM...
✅ Kerberos 认证成功！
2026-08-05 16:49:13.112546: I external/local_tsl/tsl/cuda/cudart_stub.cc:32] Could not find cuda drivers on your machine, GPU will not be used.
2026-08-05 16:49:13.120453: I external/local_tsl/tsl/cuda/cudart_stub.cc:32] Could not find cuda drivers on your machine, GPU will not be used.
2026-08-05 16:49:13.260260: I tensorflow/core/platform/cpu_feature_guard.cc:210] This TensorFlow binary is optimized to use available CPU instructions in performance-critical operations.
To enable the following instructions: AVX2 AVX512F FMA, in other operations, rebuild TensorFlow with the appropriate compiler flags.
2026-08-05 16:49:14.811873: W tensorflow/compiler/tf2tensorrt/utils/py_utils.cc:38] TF-TRT Warning: Could not find TensorRT
🔍 正在扫描本地目录: /data1/test_data/tianmu...
✅ 扫描完成！共计 137891 个文件，总体积: 144.52 GB
🚀 开始 TensorFlow 纯净并发写 HDFS 压测 (目标: hdfs://yycluster01/tmp/tensorflow_bench | 并发数: 32)...
...
 进度: [5000/137891] | 失败: 0 | 实时 RPS: 7.6 req/s | 吞吐: 163.36 MB/s
 进度: [10000/137891] | 失败: 0 | 实时 RPS: 15.2 req/s | 吞吐: 163.29 MB/s
 进度: [15000/137891] | 失败: 0 | 实时 RPS: 22.6 req/s | 吞吐: 162.42 MB/s
 进度: [20000/137891] | 失败: 0 | 实时 RPS: 29.9 req/s | 吞吐: 161.35 MB/s
 进度: [25000/137891] | 失败: 0 | 实时 RPS: 37.1 req/s | 吞吐: 160.60 MB/s
 进度: [30000/137891] | 失败: 0 | 实时 RPS: 44.2 req/s | 吞吐: 159.80 MB/s
 进度: [35000/137891] | 失败: 0 | 实时 RPS: 51.2 req/s | 吞吐: 159.14 MB/s
 进度: [40000/137891] | 失败: 0 | 实时 RPS: 58.1 req/s | 吞吐: 158.28 MB/s
 进度: [45000/137891] | 失败: 0 | 实时 RPS: 64.9 req/s | 吞吐: 157.46 MB/s
 进度: [50000/137891] | 失败: 0 | 实时 RPS: 71.0 req/s | 吞吐: 155.35 MB/s
 进度: [55000/137891] | 失败: 0 | 实时 RPS: 77.7 req/s | 吞吐: 154.73 MB/s
 进度: [60000/137891] | 失败: 0 | 实时 RPS: 84.3 req/s | 吞吐: 154.17 MB/s
 进度: [65000/137891] | 失败: 0 | 实时 RPS: 90.8 req/s | 吞吐: 153.51 MB/s
 进度: [70000/137891] | 失败: 0 | 实时 RPS: 97.2 req/s | 吞吐: 152.93 MB/s
 进度: [75000/137891] | 失败: 0 | 实时 RPS: 103.6 req/s | 吞吐: 152.36 MB/s
 进度: [80000/137891] | 失败: 0 | 实时 RPS: 109.9 req/s | 吞吐: 151.79 MB/s
 进度: [85000/137891] | 失败: 0 | 实时 RPS: 116.0 req/s | 吞吐: 151.03 MB/s
 进度: [90000/137891] | 失败: 0 | 实时 RPS: 122.1 req/s | 吞吐: 150.31 MB/s
 进度: [95000/137891] | 失败: 0 | 实时 RPS: 128.2 req/s | 吞吐: 149.75 MB/s
 进度: [100000/137891] | 失败: 0 | 实时 RPS: 134.0 req/s | 吞吐: 149.17 MB/s
 进度: [105000/137891] | 失败: 0 | 实时 RPS: 138.7 req/s | 吞吐: 148.42 MB/s
 进度: [110000/137891] | 失败: 0 | 实时 RPS: 143.4 req/s | 吞吐: 147.95 MB/s
 进度: [115000/137891] | 失败: 0 | 实时 RPS: 148.1 req/s | 吞吐: 147.34 MB/s
 进度: [120000/137891] | 失败: 0 | 实时 RPS: 145.4 req/s | 吞吐: 145.82 MB/s
 进度: [125000/137891] | 失败: 0 | 实时 RPS: 141.2 req/s | 吞吐: 144.37 MB/s
 进度: [130000/137891] | 失败: 0 | 实时 RPS: 136.4 req/s | 吞吐: 142.87 MB/s
 进度: [135000/137891] | 失败: 0 | 实时 RPS: 138.4 req/s | 吞吐: 147.20 MB/s
 进度: [137891/137891] | 失败: 0 | 实时 RPS: 140.6 req/s | 吞吐: 150.90 MB/s
============================================================
🎉 TensorFlow 纯净小文件 HDFS 压测完成！
⏱️ 总耗时     : 980.70 秒
⚡ 平均 QPS/RPS: 140.60 文件/秒
🚀 平均吞吐   : 150.90 MB/s
❌ 失败文件数 : 0
============================================================
```    
因rustfs默认是EC存储，我们也对HDFS进行EC存储测试，总耗时还是比rustfs快。  
HDFS EC存储，output:
```shell
root@test-rustfs-5:/home/liangrui06/stress# hdfs ec -getPolicy -path hdfs://yycluster01/rs_3_2/tensorflow_bench
RS-3-2-1024k
@test-rustfs-5:/home/liangrui06/stress# python3 tf_hdfs_small_files_benchmark.py 
🔑 正在使用 Keytab 进行 Kerberos 认证: test-hiido2@TESTCLUSTER.COM...
✅ Kerberos 认证成功！
2026-08-06 10:46:31.254873: I external/local_tsl/tsl/cuda/cudart_stub.cc:32] Could not find cuda drivers on your machine, GPU will not be used.
2026-08-06 10:46:31.262804: I external/local_tsl/tsl/cuda/cudart_stub.cc:32] Could not find cuda drivers on your machine, GPU will not be used.
2026-08-06 10:46:31.401894: I tensorflow/core/platform/cpu_feature_guard.cc:210] This TensorFlow binary is optimized to use available CPU instructions in performance-critical operations.
To enable the following instructions: AVX2 AVX512F FMA, in other operations, rebuild TensorFlow with the appropriate compiler flags.
2026-08-06 10:46:32.908987: W tensorflow/compiler/tf2tensorrt/utils/py_utils.cc:38] TF-TRT Warning: Could not find TensorRT
🔍 正在扫描本地目录: /data1/test_data/tianmu...
✅ 扫描完成！共计 137891 个文件，总体积: 144.52 GB
🚀 开始 TensorFlow 纯净并发写 HDFS 压测 (目标: hdfs://yycluster01/rs_3_2/tensorflow_bench | 并发数: 32)...
2026-08-06 10:46:39,452 WARN erasurecode.ErasureCodeNative: ISA-L support is not available in your platform... using builtin-java codec where applicable
 进度: [5000/137891] | 失败: 0 | 实时 RPS: 7.1 req/s | 吞吐: 152.60 MB/s
 进度: [10000/137891] | 失败: 0 | 实时 RPS: 14.0 req/s | 吞吐: 150.62 MB/s
 进度: [15000/137891] | 失败: 0 | 实时 RPS: 20.7 req/s | 吞吐: 148.80 MB/s
 进度: [20000/137891] | 失败: 0 | 实时 RPS: 27.3 req/s | 吞吐: 147.43 MB/s
 进度: [25000/137891] | 失败: 0 | 实时 RPS: 33.7 req/s | 吞吐: 146.08 MB/s
 进度: [30000/137891] | 失败: 0 | 实时 RPS: 40.0 req/s | 吞吐: 144.60 MB/s
 进度: [35000/137891] | 失败: 0 | 实时 RPS: 46.2 req/s | 吞吐: 143.38 MB/s
 进度: [40000/137891] | 失败: 0 | 实时 RPS: 52.2 req/s | 吞吐: 142.17 MB/s
 进度: [45000/137891] | 失败: 0 | 实时 RPS: 58.0 req/s | 吞吐: 140.83 MB/s
 进度: [50000/137891] | 失败: 0 | 实时 RPS: 63.7 req/s | 吞吐: 139.41 MB/s
 进度: [55000/137891] | 失败: 0 | 实时 RPS: 69.4 req/s | 吞吐: 138.20 MB/s
 进度: [60000/137891] | 失败: 0 | 实时 RPS: 74.9 req/s | 吞吐: 137.04 MB/s
 进度: [65000/137891] | 失败: 0 | 实时 RPS: 80.3 req/s | 吞吐: 135.85 MB/s
 进度: [70000/137891] | 失败: 0 | 实时 RPS: 85.6 req/s | 吞吐: 134.58 MB/s
 进度: [75000/137891] | 失败: 0 | 实时 RPS: 90.8 req/s | 吞吐: 133.55 MB/s
 进度: [80000/137891] | 失败: 0 | 实时 RPS: 95.9 req/s | 吞吐: 132.42 MB/s
 进度: [85000/137891] | 失败: 0 | 实时 RPS: 100.8 req/s | 吞吐: 131.16 MB/s
 进度: [90000/137891] | 失败: 0 | 实时 RPS: 105.6 req/s | 吞吐: 130.02 MB/s
 进度: [95000/137891] | 失败: 0 | 实时 RPS: 110.5 req/s | 吞吐: 129.00 MB/s
 进度: [100000/137891] | 失败: 0 | 实时 RPS: 115.1 req/s | 吞吐: 128.14 MB/s
 进度: [105000/137891] | 失败: 0 | 实时 RPS: 119.1 req/s | 吞吐: 127.48 MB/s
 进度: [110000/137891] | 失败: 0 | 实时 RPS: 123.3 req/s | 吞吐: 127.16 MB/s
 进度: [115000/137891] | 失败: 0 | 实时 RPS: 127.5 req/s | 吞吐: 126.85 MB/s
 进度: [120000/137891] | 失败: 0 | 实时 RPS: 126.5 req/s | 吞吐: 126.85 MB/s
 进度: [125000/137891] | 失败: 0 | 实时 RPS: 124.2 req/s | 吞吐: 126.99 MB/s
 进度: [130000/137891] | 失败: 0 | 实时 RPS: 121.3 req/s | 吞吐: 127.09 MB/s
 进度: [135000/137891] | 失败: 0 | 实时 RPS: 119.4 req/s | 吞吐: 126.94 MB/s
 进度: [137891/137891] | 失败: 0 | 实时 RPS: 118.1 req/s | 吞吐: 126.70 MB/s
============================================================
🎉 TensorFlow 纯净小文件 HDFS 压测完成！
⏱️ 总耗时     : 1168.02 秒
⚡ 平均 QPS/RPS: 118.06 文件/秒
🚀 平均吞吐   : 126.70 MB/s
❌ 失败文件数 : 0
============================================================
``` 


### 写测试总结

也研究了一些官方对比指标，在写数据上hdfs确实比对象存储快。   
**原因：** 在生成阶段，S3 协议暂存提交器处于劣势，因为提交器会将数据暂存到 RAM 或磁盘中，然后再上传到 对象服务（因为没有元数据管理）。而对于 HDFS 和 S3A Magic 提交器来说，暂存性能损失并不存在。   
<a href="https://www.min.io/blog/hdfsbenchmark#:~:text=Even%20though%20this%20step%20is%20not%20performance%2Dcritical%2C,a%20far%20cry%20from%20the%20shrinking%20Hadoop"> minio的测试 </a>   
![alt text](images/10-image.png)  

以下是基于同一套数据集（137,891 个文件，总体积 144.52 GB，并发数 32）在 HDFS 与 RustFS 上的完整压测对比总结报告。    

**一、 压测对比数据汇总表**  
| 测试场景 | 存储后端 | 协议与写入方式 | 数据冗余模式 | 总耗时 (秒) | 平均 RPS (文件/秒) | 平均吞吐 (MB/s) | 失败数 | 性能相对基准 (以HDFS非EC为100%) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 场景 1 | HDFS | TensorFlow Native (Hadoop RPC) | 副本/非 EC (3 副本) | 980.70 | 140.60 | 150.90 | 0 | 100.0% (最快) |
| 场景 2 | HDFS | TensorFlow Native (Hadoop RPC) | EC (RS-3-2-1024k) | 1168.02 | 118.06 | 126.70 | 0 | 83.9% |
| 场景 3 | RustFS | Boto3 (原生 S3 REST PUT) | EC (默认分布式 EC) | 2136.28 | 64.55 | 69.27 | 0 | 45.9% |
| 场景 4 | RustFS | TensorFlow S3 IO (tf.io.write_file) | EC (默认分布式 EC) | 2514.38 | 54.84 | 58.86 | 0 | 39.0% |

**二、 核心结论与机制诊断**    
1. 存储协议与元数据提交机制（最根本差异）  
HDFS (Native Streaming)：HDFS 拥有独立的 NameNode 进行元数据管理。客户端在写数据时是纯流式（Direct Streaming）直接推送到 DataNode，写完后在 NameNode 完成 O(1) 的轻量提交，完全不需要客户端暂存（Staging）。
S3 / RustFS (Object Staging & REST)：正如 MinIO 官方性能报告所指出，因为 S3 协议本身缺乏 POSIX 级的原子 rename 和目录节点语义，S3 客户端/驱动在写入时必须先在本地 RAM 或 /tmp 磁盘中进行暂存（Staging），然后再通过 HTTP REST API 进行上传，存在天然的额外延迟与性能损失。
2. TensorFlow S3 IO 驱动的多余探测开销  
Boto3 (64.55 RPS) 采用的是纯粹的 S3 REST API，一个文件对应 1 次 HTTP PUT，无多余逻辑。
TensorFlow S3 IO (54.84 RPS) 是将 C++ 的 FileSystem 抽象强行桥接到 S3 REST 上。为了模拟文件系统语义，每次写入前/后会发送大量的 HEAD / GET / ListObjects 请求探测路径状态（监控显示额外产生了约 36% 的 GET 请求），导致总 HTTP 请求量飙升至 Boto3 的 2.5 倍以上，进一步拖慢了速度。
3. EC（纠删码）计算与网络开销  
在 HDFS 内部，启用 RS-3-2 EC 后，耗时从 980 秒增加到 1168 秒（吞吐下降约 16%），这反映了纯粹的 Reed-Solomon 纠删码矩阵计算与分片分发开销。
但即使带上 EC 计算，HDFS 仍然比 RustFS 最快的方式（Boto3）快了近 1.8 倍，证明在小文件写入场景下，“S3 客户端 Staging 开销 + HTTP/REST 报文头开销” 对性能的影响远大于“纠删码计算”本身。




### 写压测问题

```shell
# 上传文件不要用tensorFlow_io.write_file 它会在内部使用object_list,小文件过多会频繁的调用object_list接口
# 默认值太小 DEFAULT_INTERNODE_RPC_REPLAY_CACHE_CAPACITY: usize = 1_048_576;  会让http很多交互rustfs异常  
RUSTFS_INTERNODE_RPC_REPLAY_CACHE_CAPACITY=xxx
```
底版本压测遇到的问题，已提交issues,已修复。  
Scanner bucket cache save failed： https://github.com/rustfs/rustfs/issues/4234    
304 Not Modified Server-side Internal Error：ttps://github.com/rustfs/rustfs/issues/4616   
Metacache producer failed： https://github.com/rustfs/rustfs/issues/5156  
Lock acquisition timeout for resource： https://github.com/rustfs/rustfs/issues/5506  

## 测试读


## minIO工具warp压测
install warp  
```shell
dpkg -i warp_1.5.0_amd64.deb

warp --version
warp version v1.5.0 - ddb528b

# 配置环境变量
export WARP_ACCESS_KEY_ID=accessrustfsadmin
export WARP_SECRET_ACCESS_KEY=secretrustfsadmin


warp mixed \
  --host=http://rust-work.yy.com \
  --access-key="$WARP_ACCESS_KEY_ID" \
  --secret-key="$WARP_SECRET_ACCESS_KEY" \
  --obj.size=10MiB \
  --concurrent=32 \
  --duration=5m \
  --bucket=warptest \
  --insecure


```




<div class="post-date">
  <span class="calendar-icon">📅</span>
  <span class="date-label">发布：</span>
  <time datetime="2026-07-20" class="date-value">2026-07-20</time>
</div>

<div class="outline" style="background:#f6f8fa;padding:1em 1.5em 1em 1.5em;margin-bottom:2em;border-radius:8px;">
  <strong>大纲：</strong>
  <ul id="outline-list" style="margin:0;padding-left:1.2em;"></ul>
</div>

<!--菜单栏-->
  <nav class="blog-nav">
    <button class="collapse-btn" onclick="toggleBlogNav()">☰</button>
    {% include blog_navigation.html items=site.data.blog_navigation %}
 </nav>

 <script src="/assets/blog.js"></script>
<link rel="stylesheet" href="/assets/blog.css">
<!--评论区-->
<div id="giscus-comments" style="max-width:900px;margin:2em auto 0 auto;padding:0 1em;"></div>
<script>
  insertGiscusComment('giscus-comments');
</script>