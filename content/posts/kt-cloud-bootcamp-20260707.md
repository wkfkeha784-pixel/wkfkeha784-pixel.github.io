---
title: "07.07 - Kubernetes 도입 배경과 kubeadm 클러스터 구축"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.07.07"
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 9주차"]
record_type: "daily"
study_date: "2026-07-07"
slug: "kt-cloud-bootcamp-20260707"
tags: ["Kubernetes", "Cloud Native", "kubeadm", "containerd", "Calico", "Linux"]
description: "Cloud Native와 Pod의 개념부터 kubeadm 기반 4노드 클러스터 구성, 설치 오류 해결과 원격 YAML 편집 환경까지 정리한 학습기록."
---

[전체 학습기록](../kt-cloud-bootcamp/) · [6월 29일 Elasticsearch 집계와 Logstash 입문](../kt-cloud-bootcamp-20260629/)

Docker Swarm과 Elastic Stack을 실습한 뒤 Kubernetes를 시작했다. 컨테이너를 여러 서버에 배포하고 장애가 발생하면 복구하며 수요에 따라 확장하는 과정을 자동화할 수 있는 기반을 직접 구성했다.

이번에는 Ubuntu 가상 머신 네 대를 이용해 control plane 한 대와 worker 세 대를 구축했다. 컨테이너 배포 자체보다 Linux 설정, 런타임, 노드 가입, 네트워크 준비를 확인하는 데 집중한 날이었다.

## 1. Cloud Native와 Kubernetes

Cloud Native는 클라우드에서 서비스를 운영할 때 변화에 빠르게 대응하고 장애를 견딜 수 있도록 애플리케이션과 인프라를 구성하는 접근 방식이다. 컨테이너, 마이크로서비스, 선언형 API 및 자동화는 이를 구현하는 수단이다. 반드시 모든 애플리케이션을 마이크로서비스로 나눠야 하는 것은 아니다.

| 개념 | 역할 | 운영에서 고려할 점 |
| --- | --- | --- |
| MSA | 서비스를 독립 배포 가능한 단위로 분리 | 통신, 데이터 일관성, 관측 복잡성 |
| Container | 애플리케이션 실행 환경을 이미지로 제공 | 이미지 관리, 보안, 데이터 영속성 |
| DevOps / CI/CD | 개발과 운영의 협업 및 변경 전달 자동화 | 테스트, 승인, 롤백 |
| Kubernetes | 컨테이너가 실행될 위치와 원하는 상태를 관리 | 클러스터 운영, 네트워크, 저장소 |

VM 한 대에서 컨테이너를 실행할 때는 Docker 같은 도구만으로도 충분할 수 있다. 여러 서버에 컨테이너를 배포하는 규모가 되면 실행 위치, 교체, 복제본 수, 트래픽 분산을 함께 관리할 필요가 생긴다.

Kubernetes의 자동 복구는 관리하는 리소스와 정책에 따라 동작한다. 예를 들어 Deployment는 원하는 수의 Pod를 유지하도록 컨트롤러가 상태를 조정한다. 모든 장애에서 서비스를 자동으로 정상화하는 기능은 아니며 애플리케이션과 외부 의존성의 설계도 중요하다.

## 2. 선언형 구성과 자동 확장

절차형 작업에서는 실행할 명령의 순서를 직접 결정한다. 선언형 구성은 원하는 결과를 기록해 도구가 현재 상태와 비교하도록 한다. Kubernetes에서 YAML로 복제본 수나 컨테이너 이미지 등을 정하는 방식이 대표적이다.

배포할 이미지 자체를 수정하지 않고 새 버전으로 교체하는 운영 방식은 변경 내용을 추적하고 이전 이미지로 돌아가기 쉽다. 이미지 교체가 데이터베이스 스키마나 영속 데이터까지 자동으로 되돌려 주지는 않는다.

수업에서는 CPU나 메트릭에 따라 Pod 수를 변경하는 HPA, 외부 이벤트를 확장 기준에 활용하는 KEDA도 소개했다. 이날에는 실제 자동 확장 동작까지 실습하지 않았으며 이후 수업에서 메트릭 수집과 배포 리소스를 학습한다.

## 3. 클러스터 구성 방식 선택

Kubernetes API를 익히는 것과 실제 클러스터를 운영하는 것은 필요한 작업 범위가 다르다.

| 방식 | 예시 | 관리 범위 |
| --- | --- | --- |
| 관리형 | EKS, AKS, GKE | 공급자와 사용자의 관리 책임을 분담 |
| 직접 구성 | kubeadm | 운영자가 노드, control plane, CNI 등을 직접 구성·관리 |
| 개발·테스트 중심 | minikube | 로컬 환경에서 빠르게 실습 |
| 경량 배포판 | K3s | 자원이 제한된 환경이나 간소화된 설치 |

관리형 서비스도 애플리케이션, 권한, 네트워크 정책 및 비용을 대신 관리해 주는 것은 아니다. K3s 역시 로컬 전용 도구가 아니라 운영 환경에서도 사용할 수 있는 배포판이다. 목적과 지원 범위, 장애 복구 책임에 맞춰 선택한다.

수업에서는 kubeadm을 사용했다. 설치 과정이 더 길지만 각 노드에서 무엇을 준비하고 어떤 순서로 클러스터가 만들어지는지 확인하기 좋다.

## 4. Pod와 Sidecar

Kubernetes가 배치하는 기본 작업 단위는 개별 컨테이너가 아니라 Pod다. 일반적인 Pod에는 하나 이상의 컨테이너가 들어가며 같은 Pod의 컨테이너는 네트워크 공간을 공유한다.

가령 애플리케이션 컨테이너와 보조 로그 처리 컨테이너를 한 Pod에 배치하면 공용 볼륨을 통해 파일을 공유하고 같은 네트워크 공간에서 localhost로 통신할 수 있다. 각 컨테이너는 동일한 포트에 동시에 바인딩할 수 없으므로 포트 충돌도 고려해야 한다.

보조 컨테이너를 애플리케이션 가까이에 두는 방식을 Sidecar 패턴이라고 한다. 서로 독립적으로 업데이트하거나 확장할 서비스까지 한 Pod에 넣으면 배포 단위가 커진다. 같은 수명과 자원을 공유해야 할 이유가 있을 때 사용한다.

## 5. Control plane과 worker

Control plane은 클러스터의 상태와 배치를 관리한다. worker는 실제 워크로드를 실행할 자원을 제공한다.

| 구성요소 | 역할 |
| --- | --- |
| API Server | 클러스터 요청을 인증·검증하고 API 제공 |
| etcd | 클러스터 객체의 상태를 저장 |
| Scheduler | 아직 배치되지 않은 Pod에 적합한 Node 선택 |
| Controller Manager | 원하는 상태와 실제 상태의 차이 조정 |
| kubelet | 각 Node에서 Pod의 실행 상태 관리 |
| containerd | CRI를 통해 컨테이너의 실행을 담당 |
| CNI 구현체 | Pod 네트워크 설정 |

Control plane 역시 kubelet과 런타임을 가진 노드다. kubeadm 환경에서는 기본적으로 일반 워크로드가 control plane에 배치되지 않도록 taint를 적용한다.

Taint는 Node에 붙는 배치 제약이며 toleration은 Pod가 특정 제약을 허용할 수 있게 하는 설정이다. toleration 하나만 추가하면 해당 노드에 반드시 배치되는 것은 아니다. 자원, selector, affinity 등 다른 조건도 만족해야 한다.

| Taint 효과 | 동작 |
| --- | --- |
| NoSchedule | 허용되지 않은 새 Pod의 배치 제한 |
| PreferNoSchedule | 가능한 한 해당 노드를 피하도록 함 |
| NoExecute | 허용되지 않은 새 배치를 막고 기존 Pod도 퇴거시킬 수 있음 |

## 6. 실습 환경과 구축 순서

| 구분 | 당시 확인한 값 |
| --- | --- |
| Node | master, node1, node2, node3 |
| 구성 | control plane 1대, worker 3대 |
| VM 사양 | 4 vCPU / 4GB RAM / 40GB Disk |
| 운영체제 | Ubuntu 24.04.4 LTS |
| Kubernetes | v1.31.14 |
| containerd | 2.2.4 |
| CNI | Calico v3.27.1 매니페스트 |

Kubernetes 1.31은 공식 지원이 2025년 11월 11일에 종료된 버전이다. 이 글은 당시 수업 환경을 기록한 것으로, 신규 구축에서는 지원되는 Kubernetes와 호환되는 런타임·CNI 조합을 선택해야 한다. 실습에서 노드가 Ready가 되었다는 결과를 모든 버전 조합의 호환성 보증으로 해석하지 않는다.

구축 작업은 다음 순서로 진행했다.

- 모든 노드: 기존 환경 정리, 호스트 이름 및 IP 확인, swap과 커널 설정, 런타임 준비, Kubernetes 패키지 설치
- Control plane: kubeadm init, 관리자 kubeconfig 준비
- Worker: kubeadm join
- Control plane: CNI 설치, 노드와 시스템 Pod 확인

![모든 노드 사전 준비, control plane 초기화와 worker 가입, Calico 설치 및 Ready 확인의 순서](../../images/kt-cloud-bootcamp-20260707/kubeadm-cluster-flow.svg)

## 7. VM 복구와 기존 Swarm 정리

실습 중 worker1과 worker3 VM이 삭제되어 worker2를 기준으로 복제했다. 복제 VM은 기존 머신의 네트워크 설정과 호스트 이름을 그대로 가져올 수 있다. 따라서 새로운 VM을 만들었다고 해서 곧바로 독립된 노드가 되는 것은 아니다.

각 서버에서 다음과 같이 호스트 식별 정보와 네트워크 상태를 점검했다.

```bash
hostname
ip addr
ip route
ls /etc/netplan/
```

실제 YAML 파일명에 맞춰 네트워크 설정을 변경하고, hostname과 IP를 서로 다르게 구성했다. 새 VM의 MAC 주소, machine ID와 SSH 호스트 키도 중복 여부를 확인할 대상이다. 기록에서는 IP와 hostname 확인이 중심이었다.

기존 Swarm의 Down 노드를 정리하는 과정에서는 문서에 적힌 node2와 실제 목록에 남은 worker1·worker3의 이름이 달라 `node node2 not found` 오류가 발생했다. 실제 `docker node ls`에 표시된 이름과 상태를 확인한 뒤 정리했다.

Swarm을 탈퇴한 뒤 manager 전용 명령을 사용하면 `This node is not a swarm manager`가 나타난다. 이번에는 이미 탈퇴한 상태였으므로 그 메시지는 탈퇴 실패가 아니었다. 기존 서비스가 있는 환경에서는 강제 탈퇴나 노드 삭제를 하기 전에 서비스 이동과 quorum 영향을 확인해야 한다.

## 8. 모든 노드의 Linux 설정

당시에는 kubelet의 기본 swap 정책에 맞춰 swap을 해제하고 /etc/fstab에서 재부팅 이후 설정도 정리했다. 현재 Kubernetes에서는 조건에 따라 swap을 사용하는 구성도 가능하므로 버전과 kubelet 정책을 확인해야 한다.

```bash
free -h
sudo modprobe overlay
sudo modprobe br_netfilter
sysctl net.ipv4.ip_forward
```

컨테이너 이미지의 계층형 파일시스템과 브리지 네트워크 처리 등에 필요한 모듈을 로드했다. 실습에서 적용한 커널 설정의 주요 값은 다음과 같았다.

```ini
net.bridge.bridge-nf-call-ip6tables = 1
net.bridge.bridge-nf-call-iptables = 1
net.ipv4.ip_forward = 1
```

이 값은 당시 네트워크 구성을 위한 설정이다. CNI 구현과 운영체제가 달라지면 요구 사항도 달라질 수 있다. 재부팅 이후에도 필요한 설정이 유지되는지 확인한다.

## 9. containerd와 kubelet 준비

kubelet은 CRI(Container Runtime Interface)로 런타임에 컨테이너 실행을 요청한다. 수업에서는 containerd를 사용했다. Docker Engine의 CLI와 Kubernetes에서 사용하는 CRI 런타임은 역할이 다르다.

당시 containerd 기본 설정을 생성하고 `SystemdCgroup = true`로 변경했다. systemd 기반 Linux에서 kubelet과 런타임이 같은 cgroup 드라이버를 사용하도록 맞추기 위한 설정이다. 기존 설정 파일을 무조건 덮어쓰거나 이미 운영 중인 Node의 드라이버를 즉시 변경하면 워크로드에 영향을 줄 수 있다.

```bash
sudo systemctl status containerd
sudo ctr version
```

containerd 버전에 따라 TOML의 CRI 설정 경로가 다르다. 단순히 문자열 한 개를 찾고 수정하는 대신 실제 버전의 문서와 설정을 기준으로 검사한다.

## 10. APT 저장소와 Kubernetes 패키지

당시에는 v1.31용 Kubernetes APT 저장소를 사용했다. 서명 키는 별도 keyring에 저장하고 /etc/apt/sources.list.d/kubernetes.list에서 지정했다.

```text
deb [signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg] https://pkgs.k8s.io/core:/stable:/v1.31/deb/ /
```

URL이 다음 줄로 넘어가면서 APT가 저장소 형식을 읽지 못하는 문제가 생겼다.

```text
E: Malformed entry 1 in list file /etc/apt/sources.list.d/kubernetes.list (URI)
E: The list of sources could not be read.
```

저장소 항목을 한 줄로 다시 작성한 뒤 패키지 목록을 갱신하고 설치했다. 아래는 당시 진행한 패키지 설치 단계이며, 지원이 종료된 저장소를 신규 운영에 사용하라는 의미는 아니다.

```bash
sudo apt update
sudo apt install -y kubelet kubeadm kubectl conntrack
kubeadm version
sudo apt-mark hold kubelet kubeadm kubectl
```

kubeadm은 초기화와 가입을 위한 도구이고, kubectl은 API 요청을 보내는 CLI이며, kubelet은 각 노드에서 지속적으로 실행되는 에이전트다. 패키지 hold를 통해 의도하지 않은 버전 변경을 막을 수 있지만 계획된 보안 업데이트와 업그레이드를 대체하지 않는다.

## 11. Control plane 초기화와 kubeconfig

master 노드에서 kubeadm init을 실행했다. 실제 IP와 Pod 네트워크 대역은 환경마다 다르므로 다음은 옵션의 역할을 보여 주는 템플릿이다.

```bash
# API_ADDRESS, POD_CIDR에는 검토한 실제 환경값을 먼저 지정
sudo kubeadm init \
  --apiserver-advertise-address="$API_ADDRESS" \
  --pod-network-cidr="$POD_CIDR"
```

API 서버 주소는 worker에서 접근 가능해야 하며 Pod CIDR은 호스트·서비스 네트워크와 겹치지 않고 선택한 CNI 구성과 맞아야 한다.

초기화 후 생성되는 /etc/kubernetes/admin.conf는 관리자 권한으로 클러스터에 연결하는 kubeconfig다. 일반 사용자 홈에 복사해 kubectl을 사용하는 수업 단계는 다음과 같았다.

```bash
mkdir -p "$HOME/.kube"
sudo cp -i /etc/kubernetes/admin.conf "$HOME/.kube/config"
sudo chown "$(id -u):$(id -g)" "$HOME/.kube/config"
kubectl get nodes
```

worker에서 같은 admin.conf 복사 명령을 실행했을 때 파일이 없다는 오류가 났다. worker에서는 관리자 kubeconfig를 복사할 필요가 없고 kubeadm join으로 가입한다. 운영에서는 관리자 kubeconfig를 공유하지 않고 RBAC 기반의 사용자별 자격을 사용한다.

## 12. Worker 가입과 node2 누락

초기화가 끝나면 kubeadm은 가입에 필요한 명령을 출력한다. 가입 토큰은 임시 자격 정보이며 CA 해시는 연결하는 클러스터를 확인하는 데 쓰인다. 실제 값은 공개하지 않는다.

기존 출력이 없거나 토큰이 만료되면 control plane에서 다시 발급할 수 있다.

```bash
sudo kubeadm token create --print-join-command
```

출력된 명령은 가입할 worker에서 실행한다. 토큰은 안전하게 전달하고 불필요하게 로그나 문서에 남기지 않는다.

node1과 node3은 가입했지만 node2는 목록에 나타나지 않았다. node2에서 hostname과 네트워크 연결을 확인했을 때 control plane에 ping은 응답했다. 그러나 kubeadm 자체가 없었고 kubelet 서비스도 존재하지 않았다.

```bash
kubeadm version
sudo systemctl status kubelet --no-pager
```

패키지 설치 단계가 누락된 것이 원인이었다. node2에 필요한 패키지를 설치한 뒤 새 가입 명령으로 다시 진행했고 클러스터에 등록되었다. ping 응답만으로 API 포트나 인증까지 정상이라고 보장할 수는 없지만, 이번에는 프로그램이 설치되지 않았다는 직접적인 근거가 원인 범위를 좁혀 주었다.

## 13. Calico 설치와 Ready 전환

노드 네 대가 가입한 뒤에도 처음에는 NotReady로 표시되었다. API 서버에 노드가 등록되는 것과 Pod 네트워크 준비가 마무리되는 것은 다른 단계다.

이번 실습에서는 Calico v3.27.1 매니페스트를 내려받아 적용했다. Calico는 Pod의 네트워크 연결과 네트워크 정책을 구현할 수 있는 CNI다. 신규 클러스터에서는 공식 문서로 호환 버전과 커널·네트워크 설정을 확인하고 매니페스트 내용을 검토한 뒤 적용한다.

```bash
kubectl get nodes -o wide
kubectl get pods -n kube-system
kubectl describe node node2
```

Calico 설치 후 master, node1, node2, node3가 모두 Ready로 바뀌었다. kube-system 네임스페이스에서는 Calico, CoreDNS, etcd, API Server, Scheduler, Controller Manager와 kube-proxy가 Running인 상태를 확인했다.

Ready는 Node 상태에 대한 확인이며 전체 애플리케이션, 서비스 통신, 가용성, 보안 검증까지 끝났다는 뜻은 아니다. 이후 실습에서 실제 Pod와 Service를 생성하면서 추가로 확인할 예정이다.

## 14. kubectl과 VS Code Remote SSH

강사처럼 `k get ns`를 실행했을 때 명령이 없다는 오류가 나타났다. k는 Kubernetes 기본 명령이 아니라 kubectl에 대한 shell alias다.

```bash
alias k='kubectl'
k get ns
```

필요 시 개인 shell 설정 파일에 등록해 다시 로그인한 이후에도 사용할 수 있다. namespace 목록에는 default, kube-system, kube-public, kube-node-lease가 표시되었다.

이후 VS Code Remote SSH로 master에 접속하고 Kubernetes 관련 확장을 설치했다. 원격으로 YAML을 작성하는 작업은 편리하지만 파일이 작성되었다고 Kubernetes에 실제 적용된 것은 아니다. 적용 이후의 상태와 Event를 kubectl로 확인한다.

수업 당시에는 root 직접 SSH 접속을 허용했다. 폐쇄된 교육 VM의 편의 설정이었으며 운영에서는 일반 사용자와 제한된 sudo 권한, 공개키 인증, 호스트 키 검증을 사용한다. VM 복제로 호스트 키가 바뀌었을 때도 신뢰할 수 있는 경로에서 새 지문을 확인한 후 known_hosts의 해당 항목만 갱신한다.

## 15. 구축 결과와 운영 시 추가 확인

| 확인 항목 | 당시 결과 |
| --- | --- |
| 노드 가입 | control plane 1대, worker 3대 등록 |
| 노드 상태 | 네 대 모두 Ready |
| 시스템 Pod | 주요 Pod Running |
| kubectl / k | namespace 목록 확인 |
| Remote SSH | master 접속 확인 |

가상 머신 복제부터 패키지 누락, 설정 오류까지 발생한 문제를 한 단계씩 해결했다. 단일 control plane은 구성하기 쉽지만 장애 시 API 및 관리 기능이 중단될 수 있다. 운영 환경에서는 control plane과 etcd의 가용성, 백업 및 복구, 버전 업그레이드, RBAC, 네트워크 정책 및 모니터링을 별도로 설계한다.

## 참고자료

- [Kubernetes — Installing kubeadm](https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/install-kubeadm/)
- [Kubernetes — Creating a cluster with kubeadm](https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/create-cluster-kubeadm/)
- [Kubernetes — Container Runtimes](https://kubernetes.io/docs/setup/production-environment/container-runtimes/)
- [Kubernetes — Pods](https://kubernetes.io/docs/concepts/workloads/pods/)
- [Kubernetes — Taints and Tolerations](https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/)
- [Kubernetes — 1.31 release status](https://kubernetes.io/releases/1.31/)
- [Calico — System requirements](https://docs.tigera.io/calico/latest/getting-started/kubernetes/requirements)
