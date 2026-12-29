---
title: Bluebell - AWS Web 서버 교체와 복구 자동화
date: 2026-12-29
draft: false
record_period: 2026.07.08~07.13
description: ASG로 생성한 새 EC2를 Ansible, Docker Swarm, Load Balancer와 모니터링에 편입하고 직접 HTTP 접속 실패의 원인을 구분한 기록.
categories:
- Lab & Projects
series:
- Bluebell
record_type: project
series_order: 2
study_date: '2026-07-08'
slug: bluebell-web-replacement
tags:
- AWS
- Auto Scaling
- Ansible
- Docker Swarm
- Prometheus
---

[Bluebell](../bluebell-project/)에서 Web 서버가 부족해졌을 때 기존 서비스 구성을 어떻게 되살릴지가 중요한 운영 과제였다. EC2를 새로 만들어도 그 서버에 Docker가 설치되어 있지 않거나, 컨테이너가 배치되지 않았거나, Load Balancer와 관측 대상에 연결되어 있지 않다면 사용자 요청을 처리할 수 없다.

팀은 서버 생성과 서비스의 실행 상태를 함께 복구하는 절차를 구성했다. 나는 Web/WAS 연결과 자동화 배포를 통합하고, 새 서버가 실제 요청 경로에 들어오는지 확인하는 작업을 맡았다.

## ASG와 Swarm이 관리하는 범위의 차이

프로젝트의 Web/WAS는 Docker Swarm Service로 운영했다. Swarm은 지정한 Replica 수를 유지하도록 Task를 배치한다. 컨테이너가 종료되었을 때 실행 가능한 노드에서 새 Task를 배치할 수 있지만, EC2 자체가 사라졌거나 배치할 자원이 부족하다면 Swarm만으로 새 인스턴스를 제공할 수는 없다.

| 접근 | 역할 | 고려할 점 |
| --- | --- | --- |
| 수동 EC2 교체 및 배포 | 장애 서버를 사람이 새로 구성 | 작업자의 반복 조작과 설정 차이 |
| Swarm 서비스 복구 | 남은 노드에서 Task 수렴 | 새 VM을 생성하는 기능은 아님 |
| ASG + Ansible + Swarm | VM 생성, 서버 설정, 서비스 배치를 연계 | 단계별 상태와 실행 범위를 관리해야 함 |

이 프로젝트는 기존 정적 노드를 유지하면서 부족한 수를 교체용 ASG로 보충하는 구조였다. 일반적인 트래픽 기반 자동 확장과는 목적이 달랐다. 복구 과정에서 필요한 인스턴스 수를 정상 기준과 현재 정상 정적 서버 수의 차이로 계산하는 설계를 사용했다.

~~~text
교체용 Desired = max(0, 목표 서버 수 - 정상 정적 서버 수)
~~~

ASG가 인스턴스를 만들면 등록과 배포 작업이 이어진다. Target Group 연결 자체와 ASG 용량 조정을 따로 다뤄, 연결 설정만 맞출 때 불필요한 서버가 생성되지 않도록 구성했다.

EC2 상태 변경은 EventBridge에서 감지해 AWS Systems Manager(SSM)의 Run Command를 통해 Bastion의 복구 스크립트로 전달하는 Trigger 구조도 준비했다. 그러나 7월 13일 최종 시험에서는 중복 복구와 비용 위험을 줄이기 위해 EventBridge Rule 두 개를 비활성화하고 같은 복구 경로를 통제 실행했다. 최종 시험에서 정적 Web 장애를 자동 감지해 무인으로 전 과정이 실행된 것은 아니다.

## 새 서버의 주소를 몰라도 배포할 수 있는 방식

![신규 EC2의 발견, 배포, 서비스 연결과 관측 흐름](../../images/bluebell-web-replacement/recovery-flow.svg)

처음 구성한 서버들은 주소를 알고 있으므로 고정 Inventory에 등록할 수 있었다. 하지만 ASG에서 새로 생성되는 EC2는 실행 전에 인스턴스 ID나 Private IP를 알 수 없다. 새 서버가 생길 때마다 목록을 수정해야 한다면 복구 흐름을 자동화하기 어렵다.

이를 해결하기 위해 AWS EC2 Dynamic Inventory를 사용했다. Ansible이 AWS의 인스턴스 정보와 태그를 읽어 새 서버를 Web 그룹과 Swarm Worker 그룹에 포함시키도록 구성했다. 이후 기존 Playbook에서 새 노드를 대상으로 같은 작업을 수행할 수 있었다.

자동화 작업은 Bastion에서 실행하며 크게 다음 단계로 나뉘었다.

1. Bootstrap: Docker Engine과 실행에 필요한 공통 패키지를 준비한다.
2. Swarm Join: 새 노드를 Worker로 가입시킨다.
3. 노드 역할 설정: Web 또는 WAS 역할을 Label로 지정한다.
4. 서비스 배포: 이미지와 배치 조건에 맞춰 새 노드에 Task를 실행한다.
5. 관측 대상 편입: 서버와 컨테이너의 메트릭을 수집할 수 있도록 Exporter를 준비한다.

7월 10일 디버깅 과정에서는 EC2의 이름과 Docker에서 사용하는 노드 이름이 서로 달라 Label 적용 대상 식별이 어려웠다. IP와 인벤토리 식별자를 비교해 실제 Docker Node ID를 구분하는 방식으로 정리했다. 대상이 없거나 여러 개라면 임의로 Label을 지정하지 않도록 했다.

또한 당시 배포에서는 로컬 이미지가 준비되지 않으면 서비스 실행에 실패할 수 있었다. 배포 전에 이미지 빌드 및 존재 여부를 확인해야 했다. 노드가 Swarm에 가입했다는 사실과 그 노드에서 서비스가 실행될 준비가 되었다는 사실은 같지 않았다.

## 서비스 연결과 직접 HTTP Timeout

7월 13일 팀 시험은 Web/WAS 서비스가 각각 2/2이고 교체용 ASG의 Desired가 0인 상태에서 시작했다. 교체용 Web ASG의 Desired를 0에서 1로 올려 새 EC2를 만들고, 위의 복구 경로를 실행했다. 신규 노드에서 Docker와 Swarm이 준비되고 Web Task가 배치된 뒤 Target Group 상태를 확인했다.

Bastion에서 교체 서버의 Private IP로 직접 HTTP 요청을 보냈을 때 Timeout이 발생했다. 서버 자체의 문제인지 확인하기 위해 나는 서버 내부 HTTP, Target Group, Public ALB의 응답을 비교했다.

![Bastion의 직접 접속 실패와 정상 서비스 경로를 구분한 사례](../../images/bluebell-web-replacement/validation-paths.svg)

| 확인 경로 | 당시 결과 | 의미 |
| --- | --- | --- |
| 교체 서버 내부 localhost | HTTP 200 | 로컬 Web 응답 확인 |
| Bastion → 교체 서버 직접 HTTP | Timeout | 해당 발신 경로의 접근 실패 |
| Web Target Group | Healthy | Load Balancer 상태 검사 정상 |
| Public ALB의 주요 경로 | HTTP 200 | 실제 진입 경로 응답 확인 |

Security Group을 확인해 보니 Bastion에서 Web의 HTTP 포트로 직접 접근하는 경로는 허용되지 않았다. 서버 내부와 Public ALB에서는 HTTP 200이 반환됐다. 직접 접속 실패를 애플리케이션 장애가 아닌 접근 경로의 차이로 판단했다.

Bastion의 접근 권한을 넓히기보다 서버 내부 HTTP, Target Group 상태, Public ALB 응답을 최종 확인 기준으로 삼았다. 단순히 Swarm Service가 2/2인지 보는 것만으로는 어느 노드에 Task가 배치되어 있는지 알 수 없기 때문에 새 노드에 Web Task가 실제 실행 중인 상태도 함께 확인했다.

## 새 서버를 관측 체계에 연결하기

교체 노드에 node_exporter와 cAdvisor를 배포했다. node_exporter는 CPU·메모리 등 서버 수준의 지표를 제공하고 cAdvisor는 컨테이너의 리소스 사용 정보를 수집할 수 있도록 한다.

Prometheus의 파일 기반 서비스 발견(file_sd)을 통해 새 서버 주소를 대상 목록에 추가했다. 교체 노드의 Exporter 포트에는 테스트 모니터의 Security Group에서 오는 연결만 허용했고, 운영용 모니터에 영향을 주지 않도록 별도의 시험용 환경을 사용했다. 이 환경에서 새 서버의 두 Exporter 대상이 UP으로 확인됐다.

교체 노드를 종료한 뒤에는 이전 주소가 Prometheus에서 DOWN 대상으로 남는 문제가 있었다. 서버가 사라진 것 자체는 예정된 정리 작업이었지만 수집 대상 목록은 이전 상태를 가지고 있었다. 운영자가 AWS의 현재 상태에 맞게 Target JSON을 다시 생성하고 Prometheus를 갱신해 남아 있던 대상도 정리했다. 이 작업은 E2E Cleanup 내부에서 자동으로 수행된 것이 아니라 시험 이후 별도의 대상 갱신 절차였다.

## 시험을 종료하고 기존 상태로 복원하기

복구 절차는 기본적으로 계획을 먼저 확인하고 실제 변경 실행에는 명시적인 확인을 요구하도록 구성했다. 새 인스턴스가 교체용 ASG에서 생성된 것인지 확인하고, 중복 실행을 방지하며 기존 정적 노드를 자동 종료하지 않도록 제한했다.

최종 시험에서는 새 Web 노드가 요청을 처리할 수 있는 상태에 도달한 뒤 교체용 ASG의 Desired를 다시 0으로 만들었다. 기존 Web/WAS 서비스가 각각 2/2로 돌아왔고 종료된 교체 노드의 Swarm 등록과 모니터링 대상도 정리했다.

ASG는 서버를 만드는 역할을 수행하지만, 서비스 정상화까지 책임지는 것은 아니다. Bluebell에서는 새 서버를 발견해 설정하고 서비스·Load Balancer·관측 체계에 연결하는 과정을 하나의 복구 절차로 구성했다.

## 참고자료

- [AWS - Auto Scaling Group에 Load Balancer 연결](https://docs.aws.amazon.com/autoscaling/ec2/userguide/attach-load-balancer-asg.html)
- [AWS - Application Load Balancer 대상 그룹 상태 검사](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html)
- [Ansible - AWS EC2 Inventory](https://docs.ansible.com/projects/ansible/latest/collections/amazon/aws/aws_ec2_inventory.html)
- [Docker - Swarm Service 배포](https://docs.docker.com/engine/swarm/services/)
- [Prometheus - 파일 기반 서비스 발견](https://prometheus.io/docs/guides/file-sd/)
