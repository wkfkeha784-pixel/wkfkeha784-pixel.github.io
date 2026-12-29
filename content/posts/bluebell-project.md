---
title: Bluebell - AWS와 로컬 DB를 연결한 3계층 인프라
date: 2026-12-29
draft: false
record_period: 2026.06.11~07.14
description: AWS Web·WAS와 로컬 DB를 연결하고 배포와 서버 교체, 운영 관측을 하나의 흐름으로 구성한 팀 프로젝트.
categories:
- Lab & Projects
series:
- Bluebell
record_type: project
series_order: 1
study_date: '2026-06-11'
slug: bluebell-project
tags:
- AWS
- Load Balancing
- Ansible
- Docker Swarm
- Monitoring
---

첫 번째 팀 프로젝트 Bluebell에서는 웹 서비스가 정상적으로 동작하는 환경을 구축하는 것에서 시작해, 서버에 문제가 생겼을 때 어떻게 다시 서비스에 편입할 수 있을지까지 다뤘다. 복구가 수작업에 의존하면 새 서버마다 설정이 달라지거나 정상화 기준이 모호해질 수 있었다. 구성과 배포를 반복 가능한 절차로 만들고, 복구 후 실제 요청을 처리하는 상태까지 확인하는 것이 목표였다.

2026년 6월 11일부터 7월 14일까지 진행한 5인 팀 프로젝트다. 팀장으로 일정과 통합 작업을 조율하고 Web–WAS 구축, AWS 연결 및 배포·복구 검증을 담당했다.

## 사용자 요청과 관리 경로를 분리한 구조

Bluebell은 AWS에 Web, WAS, Bastion과 Monitoring을 두고 로컬 환경의 DB Proxy와 MariaDB를 연결한 하이브리드 3-Tier 구조였다.

~~~text
사용자
  → Public ALB
  → Web (Nginx)
  → Internal WAS LB
  → WAS (Flask API)
  → DB Proxy (로컬)
  → MariaDB (로컬)
~~~

외부 사용자 요청은 Public ALB(Application Load Balancer)로 들어온다. Nginx는 화면을 제공하고 API 요청을 내부 WAS 로드밸런서로 전달한다. Flask는 애플리케이션 요청을 처리하고 DB가 필요할 때 로컬 환경의 Proxy를 경유한다.

외부 요청을 처리하는 진입점과 내부 API의 진입점을 분리하면 WAS를 인터넷에 직접 노출하지 않고 각 계층의 상태를 관리할 수 있다. Web이 바라보는 WAS의 접점도 개별 서버 IP가 아닌 내부 로드밸런서의 DNS로 구성했다. 특정 WAS가 교체되더라도 Web 설정에서 서버 주소를 매번 바꿀 필요가 없다. 직접 IP에 연결하는 방식은 단순하지만 서버 교체 시 주소 변경에 의존한다. Swarm의 서비스 이름을 사용하는 방법도 있지만 AWS의 Target Group Health Check와 연계해 WAS 대상을 관리하는 내부 LB 구조를 사용했다.

7월 7일 Web의 `WAS_UPSTREAM`이 내부 LB DNS를 바라보는지 확인했고, Public ALB를 통한 `/api/health`와 `/api/server`는 정상 응답했다. 반면 DB 쿼리를 포함한 API에는 오류가 남아 DB 담당 영역으로 분리했다. 이때 확인한 것은 Web과 WAS의 연결이며, 뒤쪽 DB까지 포함한 전체 서비스 정상화는 아니었다.

### AWS와 로컬 DB의 연결

AWS VPC 안에 있는 WAS와 팀의 로컬 VM은 다른 네트워크에 있었다. 초기 연결 작업에서는 Tailscale을 이용해 이들 사이에 사설 통신 경로를 구성했다. 로컬 공유기의 포트 포워딩으로 DB 포트를 인터넷에 노출하는 대신 별도의 연결망을 이용하는 방식이었다.

최종 서비스에서는 DB Proxy가 WAS의 DB 접점이 되는 구조로 정리했다. 팀의 DB 담당 영역에서는 MariaDB 복제와 백업을 다뤘다. Web–WAS API가 정상이어도 DB 연결과 쿼리 실행은 별도로 확인해야 하는 이유가 바로 이처럼 환경과 요청 경로가 나뉘기 때문이다.

## 서버 구성과 서비스 배포를 나누기

Bastion은 사용자의 웹 요청이 지나가는 서버가 아니라 운영자가 배포와 관리를 수행하는 지점이었다. Ansible의 Control Node와 Docker Swarm Manager를 맡고, Web과 WAS는 Swarm Worker로 실행했다.

| 기술 | 프로젝트에서 맡은 역할 |
| --- | --- |
| EC2 / Auto Scaling Group | 인스턴스 실행 및 교체 서버 생성 |
| ALB / Target Group | 외부·내부 계층의 요청 전달 및 대상 상태 관리 |
| Ansible | 서버 초기화, Docker 설치와 설정, 배포 작업 표준화 |
| Docker Swarm | Web·WAS 서비스의 Replica와 Task 배치 관리 |
| EventBridge / Systems Manager | EC2 상태 변경과 복구 작업을 연결하는 Trigger 구조 |
| Prometheus / Grafana | 서버·컨테이너 등의 상태 관측 |

서버에 직접 접속해 패키지를 설치하고 컨테이너를 하나씩 실행할 수도 있지만, 서버 수가 늘거나 새 서버를 만들 때마다 같은 절차가 필요하다. Ansible Playbook으로 서버 준비를 정리하고 Swarm으로 서비스의 원하는 실행 개수를 관리하는 구조를 사용했다. 두 기술은 같은 일을 하는 것이 아니라 운영체제 환경을 준비하는 일과 컨테이너를 서비스로 유지하는 일을 나눠 처리했다.

Web/WAS Swarm Service는 각각 두 개의 Replica를 기본 상태로 삼았다. Auto Scaling Group(ASG)은 이 정적 구성을 보완하는 교체용 EC2를 생성하는 데 활용했다.

## 내가 맡은 작업

- Web–WAS 경로 및 Load Balancer 연결을 확인하고 Ansible·Docker Swarm 기반 배포를 통합했다.
- 팀이 구성한 Web Replacement 복구 경로의 실행 조건을 점검하고, 신규 서버가 서비스와 Load Balancer에 편입되는 과정 및 Cleanup을 확인했다.
- 교체 노드의 로컬 HTTP, Target Group, Public ALB 응답을 비교해 관리 서버의 직접 접속 실패와 애플리케이션 문제를 구분했다.

DB Proxy·MariaDB의 세부 구현과 모니터링 전체 구축은 팀의 다른 담당 영역을 포함한다. 복구 자동화 또한 팀의 공동 결과물이며, 나는 Web/WAS 통합과 시험을 중심으로 참여했다.

7월 13일 최종 교체 시험에서는 ASG로 생성한 Web 서버에 서비스를 배치하고 실제 요청 경로와 테스트 모니터링을 확인했다. 시험용 자원을 정리해 기존 운영 상태로 복원한 뒤 7월 14일 최종 발표로 프로젝트를 마쳤다.

## 상세 프로젝트 기록

- [AWS Web 서버 교체와 복구 자동화](../bluebell-web-replacement/)
