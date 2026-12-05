---
title: "05.14 - 정적 라우팅, NAT/PAT 및 Linux 웹서버 실습"
date: 2026-12-03
draft: false
record_period: "학습일 2026.05.14"
description: "NAT/PAT 주소 변환, GNS3 정적 라우팅, VMware VMnet, Rocky Linux Apache 설치 및 VM 복제 후 접속 문제 점검."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 1주차"]
record_type: "daily"
study_date: "2026-05-14"
tags: ["KT Cloud Bootcamp", "Network", "GNS3", "Linux", "AWS", "Virtualization"]
---

GNS3와 VMware를 연결해 본사망·지사망·인터넷 방향 네트워크를 구성하고, Rocky Linux 웹서버와 지사 클라이언트를 준비했다. NAT/PAT의 원리부터 실제 라우팅 경로와 서버 접속 문제까지 함께 정리한다.

[부트캠프 1주차 학습기록](../kt-cloud-bootcamp-week-01/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. NAT와 PAT

**NAT (Network Address Translation)**: 패킷의 IP 주소를 변환하는 기술. 대표적으로 사설 IPv4 네트워크에서 인터넷으로 나갈 때 출발지 주소를 변환한다.

**PAT (Port Address Translation)**: IP 주소와 전송 계층 포트 등을 변환해 여러 연결을 구분하는 NAT 방식. NAPT(Network Address and Port Translation)라고도 한다.

| 구분 | NAT | PAT |
| --- | --- | --- |
| 변환 정보 | IP 주소 | IP 주소 + TCP/UDP 포트 등 |
| 관련 계층 | L3 | L3 + L4 |
| 대표 활용 | 주소 간 매핑 | 제한된 공인 주소 공유 |

![세 내부 연결이 서로 다른 외부 포트로 매핑되는 PAT 개념도](../../images/kt-cloud-bootcamp-20260514/pat.svg)

다음은 문서화용 주소를 사용한 변환 예시다. 세 연결이 동일한 외부 웹서버로 TCP 통신한다고 가정한다.

| 내부 출발지 | 변환된 출발지 |
| --- | --- |
| 192.0.2.10:1234 | 203.0.113.9:40001 |
| 192.0.2.20:1235 | 203.0.113.9:40002 |
| 192.0.2.30:1234 | 203.0.113.9:40003 |

NAT 장비는 변환 상태를 관리하며 응답 패킷의 목적지 주소·포트를 원래 내부 연결에 맞게 되돌린다. 실제 포트 할당 방식은 장비와 프로토콜에 따라 달라진다.

### Static NAT, Dynamic NAT, Static PAT, Dynamic PAT

| 방식 | 매핑 | 활용 |
| --- | --- | --- |
| Static NAT | 고정 주소 1:1 | 일정한 외부 주소가 필요한 서버 |
| Dynamic NAT | 주소 Pool에서 임시 할당 | 여러 공인 주소를 동적으로 사용 |
| Static PAT | 고정 주소·포트 매핑 | 특정 외부 포트를 내부 서비스로 전달 |
| Dynamic PAT | 주소 및 포트를 동적으로 매핑 | 여러 내부 장비의 외부 통신 |

Dynamic NAT는 사용 가능한 주소 Pool에 제한을 받는다. Dynamic PAT도 변환 상태 및 포트 자원이 무한한 것은 아니다.

### AWS 및 컨테이너와 연결

| 기술 | 관련 개념 |
| --- | --- |
| Elastic IP | EC2의 Private IPv4와 고정 공인 IPv4 매핑 |
| Public NAT Gateway | Private EC2의 외부 통신, 주소·포트 변환 |
| Docker 포트 매핑 | Host의 특정 포트를 Container 서비스에 연결 |
| Kubernetes NodePort | 노드 포트를 통해 Service로 트래픽 전달 |

```bash
docker run -p 8080:80 nginx
```

Docker 명령은 포트 매핑을 이해하기 위한 예시이며 당일 실행 결과는 아니다. NodePort의 실제 전달 방식은 Kubernetes 네트워크 구현에 따라 달라지므로 두 기술을 정적 PAT와 완전히 동일한 것으로 보지는 않는다.

> [!NOTE]
> NAT는 방화벽이나 라우팅의 대체물이 아니다. 외부 접근 여부는 경로, 주소 매핑, 접근 제어와 서비스 상태를 함께 확인해야 한다.

## 2. 네트워크 장비의 발전

```text
Standalone → 공유 매체 / Hub → Bridge → Switch
```

| 장비 | 계층 | 전달 방식 |
| --- | --- | --- |
| Hub | L1 | 수신 신호를 다른 포트로 반복 |
| Bridge | L2 | MAC 주소 학습 및 프레임 전달·필터링 |
| Switch | L2 (기본 기능) | MAC Address Table 기반 전달 |

**Multi-Access**: 여러 장비가 통신 매체를 공유하는 구조. Hub에서는 충돌 가능성이 있고, Switch는 포트별 충돌 영역을 분리할 수 있다. 현대의 Full Duplex Ethernet 링크에서는 일반적으로 충돌이 발생하지 않는다.

Switch는 수신 프레임의 출발지 MAC과 포트를 학습한다. 목적지 MAC을 알고 있으면 해당 포트로 전달하고, Unknown Unicast 또는 Broadcast는 같은 VLAN의 해당 포트들로 Flooding할 수 있다.

서로 다른 제조사의 장비를 연결하는 Multi Vendor 환경에서는 표준 프로토콜이 중요하다. OSI 계층과 Encapsulation은 각 장비가 어느 계층의 정보를 사용하는지 이해하는 기준이 된다.

## 3. WAN, IDC 및 Cloud

| 개념 | 역할 |
| --- | --- |
| WAN (Wide Area Network) | 멀리 떨어진 LAN 연결 |
| SP (Service Provider) | 통신 회선과 네트워크 서비스 제공 |
| Virtual Circuit | 물리 공유망 위의 논리적 회선 |
| Hosting | 서버 및 운영 환경 제공 |
| IDC (Internet Data Center) | 서버·네트워크 장비 운영 시설 |
| UPS (Uninterruptible Power Supply) | 전원 장애 시 일정 시간 전력 공급 |
| Region | 클라우드의 지리적 서비스 지역 |
| Migration | 서버·데이터·서비스를 다른 환경으로 이전 |
| SD-WAN (Software-Defined WAN) | WAN 정책과 경로를 소프트웨어 기반으로 관리 |

자체 웹서버 운영에는 장비뿐 아니라 전력, 냉각, 네트워크 회선, 보안, 관리 인력이 필요하다. Hosting과 IDC는 이러한 환경을 제공하며, 가상화·자동화는 클라우드에서 자원을 서비스로 제공하는 기반이 된다.

SD-WAN은 여러 지사 및 클라우드 연결의 경로와 정책을 중앙에서 관리하는 데 활용할 수 있다. 이날은 WAN 발전 흐름과 개념을 공부했으며 SD-WAN을 구축한 것은 아니다.

## 4. Static Route와 Default Route

| 용어 | 의미 |
| --- | --- |
| Connected Route (C) | 활성 인터페이스에 직접 연결된 네트워크 경로 |
| Static Route (S) | 관리자가 지정한 경로 |
| Dynamic Routing | 라우팅 프로토콜로 경로 정보 교환 |
| Next-hop | 패킷을 넘길 다음 라우터 또는 전달 대상 |
| Default Route | 더 구체적인 경로가 없을 때 사용하는 기본 경로 |

Cisco IOS 설정 형식:

```text
ip route <destination-network> <subnet-mask> <next-hop>
no ip route <destination-network> <subnet-mask> <next-hop>
ip route 0.0.0.0 0.0.0.0 <next-hop>
```

IPv4 기본 경로는 `0.0.0.0/0`이다. 모든 IPv4 목적지에 일치하지만 더 긴 Prefix가 일치하면 그 경로가 우선된다.

### Longest Prefix Match

| 목적지 Prefix | 전달 방향 예시 |
| --- | --- |
| 192.0.2.0/25 | HQ |
| 192.0.2.0/24 | 상위 집계 경로 |
| 0.0.0.0/0 | 외부 방향 |

목적지가 `192.0.2.111`이면 /25, /24, /0이 모두 일치한다. 가장 구체적인 /25가 선택된다. 위 표는 실제 구성과 별개의 경로 선택 예시다.

### Route Summarization

여러 경로를 하나의 Prefix로 묶어 라우팅 테이블을 단순화하는 방식. 예를 들어 같은 다음 홉을 사용하는 두 개의 연속 /25는 정렬 조건을 만족하면 /24로 축약할 수 있다.

지나치게 넓게 축약하면 다른 사이트의 경로나 의도하지 않은 목적지까지 포함할 수 있다. 실제 도달 가능 범위, 다음 홉, 누락된 네트워크를 확인한 뒤 적용한다.

## 5. GNS3 본사·지사 네트워크 실습

![HQ와 BR1 라우터를 NAT Router로 연결하고 VMnet8을 인터넷 방향으로 연결한 구성도](../../images/kt-cloud-bootcamp-20260514/topology.svg)

원본 실습의 연결 관계와 인터페이스 번호를 유지하고, 주소는 공개용 문서화 대역으로 재구성했다. 라우터 간 링크는 서로 겹치지 않는 /28로 축소했다. 실제 당시 주소와 동일한 설정은 아니다.

| 구간 | 예시 대역 | 역할 |
| --- | --- | --- |
| VMnet1 | 192.0.2.0/24 | 본사 LAN |
| HQ ↔ NAT | 203.0.113.0/28 | 라우터 간 연결 |
| NAT ↔ BR1 | 203.0.113.16/28 | 라우터 간 연결 |
| VMnet2 | 198.51.100.0/24 | 지사 LAN |
| VMnet8 | 203.0.113.32/28 | 인터넷 방향 실습망 |

| 라우터 | Interface | 예시 주소 |
| --- | --- | --- |
| HQ | f0/0 | 203.0.113.1/28 |
| HQ | f0/1 | 192.0.2.2/24 |
| NAT | f0/1 | 203.0.113.2/28 |
| NAT | f1/0 | 203.0.113.18/28 |
| NAT | f0/0 | 203.0.113.43/28 |
| BR1 | f0/0 | 203.0.113.19/28 |
| BR1 | f0/1 | 198.51.100.2/24 |

### Cisco IOS 설정 모드

| 모드 | 대표 명령 |
| --- | --- |
| User EXEC | enable |
| Privileged EXEC | show ip route, configure terminal |
| Global Configuration | interface, ip route |
| Interface Configuration | ip address, no shutdown |

`exit`는 한 단계 이전 모드, `end`는 Privileged EXEC로 돌아간다. 설정 모드에서는 `do show ip interface brief`처럼 조회 명령을 사용할 수 있다. `?`와 Tab은 명령어 도움말과 자동완성에 활용한다.

### 인터페이스 설정 예시

HQ 라우터:

```text
enable
configure terminal
interface FastEthernet0/0
 ip address 203.0.113.1 255.255.255.240
 no shutdown
exit
interface FastEthernet0/1
 ip address 192.0.2.2 255.255.255.0
 no shutdown
end
show ip interface brief
show ip route
```

NAT 및 BR1도 위 주소표에 맞춰 인터페이스를 설정한다. `administratively down`이면 관리상 비활성화된 상태를 확인한다. `up/up`은 인터페이스와 Line Protocol 상태를 의미하며 전체 경로 정상 여부와는 다르다.

### 경로 설정 예시

HQ:

```text
ip route 0.0.0.0 0.0.0.0 203.0.113.2
```

BR1:

```text
ip route 0.0.0.0 0.0.0.0 203.0.113.18
```

NAT Router:

```text
ip route 192.0.2.0 255.255.255.0 203.0.113.1
ip route 198.51.100.0 255.255.255.0 203.0.113.19
ip route 0.0.0.0 0.0.0.0 203.0.113.34
```

위 명령은 각각 Global Configuration 모드에서 입력하는 예시다. 가운데 라우터는 양쪽 LAN의 구체적인 경로와 외부 기본 경로를 함께 가진다. 본사·지사 내부 통신에는 주소 변환이 반드시 필요한 것은 아니다.

## 6. VMware VMnet과 인터넷 방향 연결

| VMnet | 유형 | 실습 역할 |
| --- | --- | --- |
| VMnet0 | Bridged | 실제 LAN 연결 |
| VMnet1 | Host-only | 본사 LAN |
| VMnet2 | Host-only | 지사 LAN |
| VMnet8 | NAT | 인터넷 방향 |

![Bridged, Host-only, NAT 가상 네트워크 연결 방식 비교](../../images/kt-cloud-bootcamp-20260514/vmnet.svg)

VMnet 번호와 역할은 VMware 설정에 따라 바뀔 수 있다. Host-only는 기본적으로 외부망과 직접 연결되지 않으며, 서로 다른 Host-only 네트워크를 연결하려면 라우터 등 별도 경로가 필요하다.

GNS3 Cloud 노드는 GNS3 내부 라우터를 VMware 가상 어댑터에 연결한다. 실습에서는 Cloud3를 VMnet8에 연결했다.

### Host Adapter와 NAT Gateway 구분

| 예시 주소 | 역할 |
| --- | --- |
| 203.0.113.33 | Windows Host의 VMnet8 가상 어댑터 |
| 203.0.113.34 | VMware NAT Gateway |
| 203.0.113.43 | GNS3 NAT Router 외부 인터페이스 |

VMnet8은 실제 공인 주소 대역이 아니라 인터넷 방향을 모사한 실습망이다. GNS3의 NAT Router와 VMware NAT Gateway는 별도의 구성 요소다.

### 실제 관찰 기록

| 검사 | 당시 기록 |
| --- | --- |
| NAT Router → VMnet8 Gateway | 최초 성공률 60%, 재시도 100% |
| NAT Router → 외부 DNS 서버 ICMP | 성공률 60% |

첫 테스트의 일부 손실은 ARP나 초기 링크 상태 등이 원인일 수 있으나 정확한 원인은 확정하지 않았다. 외부 DNS 서버로의 ICMP 일부 성공은 해당 라우터에서 외부 방향 통신이 가능했음을 보여준다. 내부 PC의 인터넷 접근까지 검증한 결과는 아니다.

## 7. Rocky Linux VM 구성

**HQWEB**: 본사 내부 웹서버 역할로 만든 Rocky Linux VM.

| 항목 | 당시 구성 |
| --- | --- |
| OS | Rocky Linux |
| vCPU | 2 (1 processor × 2 cores) |
| Memory | 4 GB |
| 가상 디스크 | 최대 20 GB |
| 설치 매체 | ISO |
| Network | VMnet1 (Host-only) |

설치 ISO를 가상 CD/DVD에 연결해 OS를 설치하고, 네트워크 어댑터를 본사망에 연결했다. 불필요한 USB Controller, Sound Card 등은 제거하는 방향으로 구성했다. root는 최고 관리자 계정이므로 운영 환경에서는 필요한 권한만 사용하는 것이 원칙이다.

### Thin Provision과 Thick Provision

| 구분 | Thin | Thick |
| --- | --- | --- |
| 저장 공간 | 데이터 기록에 따라 점진적으로 할당 | 설정 용량을 미리 확보 |
| 장점 | 초기 공간 절약 | 용량 계획에 유리 |
| 주의 | Host 저장소 부족, Overcommit | 초기 공간 사용 증가 |

원본에는 VM 생성 시 Current Size 2.6 MB, Maximum Size 20 GB가 기록되어 있다. 설치 완료 후 전체 사용량을 나타내는 값은 아니다.

**Block Storage**: OS에서 디스크처럼 인식해 파일시스템을 구성할 수 있는 저장소. VMware 가상 디스크, AWS EBS, OpenStack Cinder 볼륨과 연결되는 개념이다.

### 서버·클라이언트 주소 예시

| 항목 | HQWEB | BRCLIENT |
| --- | --- | --- |
| 역할 | 본사 Web Server | 지사 Client |
| Network | VMnet1 | VMnet2 |
| IPv4 | 192.0.2.111/24 | 198.51.100.111/24 |
| Gateway | 192.0.2.2 | 198.51.100.2 |

고정 주소를 직접 입력하는 방식으로 구성했다. 운영 환경에서는 DHCP 예약이나 클라우드 주소 관리도 사용할 수 있다.

## 8. Apache httpd 설치 및 서비스 관리

실습에서는 HQWEB의 Firefox에서 외부 웹페이지에 접근한 기록이 있고, 이어 Apache를 설치했다. 앞선 라우터 테스트 이후 내부 서버에서도 외부 웹 접근이 관찰된 것이다. 다만 정확한 NAT 변환 규칙과 모든 통신 성공 여부는 해당 기록만으로 재현·확정할 수 없다.

Rocky/RHEL 계열에서 `httpd`는 Apache HTTP Server의 패키지와 서비스 이름이다.

### 설치 및 기본 페이지 생성

당시 root 환경에서 사용한 명령:

```bash
yum -y install httpd
echo "<h1> GO KIA TIGERS </h1>" > /var/www/html/index.html
cat /var/www/html/index.html
systemctl start httpd
systemctl enable httpd
```

| 명령 / 경로 | 역할 |
| --- | --- |
| yum -y install | 패키지 설치, 질문에 자동 승인 |
| /var/www/html/ | 기본 DocumentRoot 예시 |
| index.html | 기본 요청 시 제공할 페이지 |
| echo / cat | 문자열 출력 / 파일 내용 확인 |
| > | 표준 출력을 파일에 저장(기존 내용 덮어쓰기) |

HTML의 `h1`은 제목 요소다. 당시 Firefox에서 `localhost`를 열었을 때 테스트 페이지가 표시되었다. 이는 로컬 웹서비스 응답 관찰이며 다른 네트워크에서의 접근까지 입증하지는 않는다.

### Linux 기본 명령 복습

```bash
pwd
ls -l
cd /var/www/html
name=HQWEB
echo "$name"
```

Bash 변수 할당은 `=` 앞뒤에 공백을 두지 않는다. 위 명령은 복습 예시다.

### systemctl과 firewalld

| 명령 | 역할 |
| --- | --- |
| start | 지금 서비스 실행 |
| stop | 지금 서비스 중지 |
| enable | 부팅 등에서 자동 활성화 설정 |
| disable | 자동 활성화 설정 해제 |
| status | 현재 상태 확인 |

> [!WARNING]
> 당시 수업에서는 네트워크 연결 문제를 단순화하기 위해 firewalld를 중지하고 자동 실행도 해제했다. 운영 서버에서 이를 그대로 적용하는 것은 적절하지 않다. 방화벽을 유지하고 필요한 서비스만 허용해야 한다.

운영 환경의 HTTP 허용 예시(firewalld 실행 중, 실제 활성 Zone 확인 후 적용):

```bash
sudo firewall-cmd --get-active-zones
sudo firewall-cmd --zone=public --permanent --add-service=http
sudo firewall-cmd --reload
sudo firewall-cmd --zone=public --list-services
```

public은 설명용 Zone이다. 실제 서버의 Zone, 접근 대상 및 변경 범위에 맞춰 설정한다. 원격 운영 서버에서는 reload 전 영구 설정과 관리 접속 허용 여부를 확인한다. reload 시 영구 설정이 적용되며 별도로 저장하지 않은 runtime 변경은 사라질 수 있다.

## 9. VM Full Clone 및 BRCLIENT 구성

Full Clone은 기존 VM의 디스크와 설정 등을 독립적으로 복제하는 기능이다. 원본 VM 없이 실행할 수 있지만 Guest OS 내부의 주소·설정·파일도 복사될 수 있다.

![HQWEB Full Clone 후 BRCLIENT의 네트워크와 식별 정보를 변경하는 구성도](../../images/kt-cloud-bootcamp-20260514/clone.svg)

당시 HQWEB을 Full Clone하여 BRCLIENT를 만들고 지사망 VMnet2로 변경했다.

| 점검 항목 | 변경·확인 이유 |
| --- | --- |
| VMnet | 올바른 네트워크에 연결 |
| IP / Gateway / DNS | 주소 중복과 경로 오류 방지 |
| Hostname | 서버 식별 |
| MAC 주소 | 네트워크 인터페이스 중복 확인 |
| 서비스 및 웹 문서 | 서버 역할 및 응답 대상 구분 |
| 계정·인증 정보 | 불필요한 권한 및 복제된 자격증명 점검 |

VMware가 가상 NIC의 MAC을 새로 생성할 수 있으므로 모든 설정이 반드시 동일하다고 가정하지 않는다. 복제 후 실제 값을 확인한다.

## 10. 실습 중 발생한 문제

### 문제 1 — Windows Host에서 HQ Router로 ping 실패

Windows의 VMnet1 어댑터와 HQ Router의 VMnet1 인터페이스는 같은 서브넷에 구성했다. 그러나 당시 ping에서 대상 호스트에 연결할 수 없다는 메시지와 timeout이 발생했다.

| 확인 대상 | 명령 / 방법 |
| --- | --- |
| Windows IP·어댑터 | ipconfig, 가상 어댑터 활성 상태 |
| VMnet 연결 | GNS3 Cloud1의 연결 대상 |
| Router IP·Mask | show ip interface brief |
| 인터페이스 상태 | show interface, no shutdown 여부 |
| L2 도달 가능성 | ARP 상태 및 동일 대역 다른 장비와 비교 |
| 방화벽 | ICMP 및 접근 제어 확인 |

같은 서브넷이라면 일반적으로 기본 Gateway를 거치지 않고 ARP로 상대 주소를 찾는다. 따라서 이 사례는 외부 Default Route보다 VMnet·인터페이스·로컬 링크를 먼저 확인할 필요가 있다.

당시 노트에는 원인 후보와 점검 순서가 남아 있지만 단일 원인 확정 또는 조치 후 성공 증거는 없다.

### 문제 2 — Clone 후 같은 웹페이지가 표시됨

BRCLIENT에서 IP 설정을 바꾸기 전 본사 웹서버 주소를 열었는데 동일한 테스트 페이지가 나타났다. 본사 서버에 정상적으로 접속한 것인지 혼동했다.

| 원인 후보 | 확인 방법 |
| --- | --- |
| Clone된 웹 문서·httpd | 각 VM의 localhost 응답 확인 |
| 원본 IP 설정 복제 | ip addr, ip route |
| 잘못된 VMnet 연결 | 가상 NIC 연결 대상 확인 |
| 브라우저 캐시 | curl로 신규 요청, 웹서버 로그 대조 |

특히 복제 VM에 원래 서버 주소가 그대로 설정되어 있으면 해당 주소에 대한 요청이 자신의 로컬 서비스로 전달될 수 있다. 같은 HTML을 봤다는 사실만으로 실제 원격 서버까지 접근했다고 판단할 수 없다.

### 확인 방법 — 서버별 응답 구분

원본 노트에 정리한 후속 확인 방법이다. 실제 당시 이 명령을 전부 실행해 문제를 해결했다는 기록은 없다.

HQWEB에서(root 또는 적절한 권한):

```bash
echo "<h1> HQWEB PAGE </h1>" > /var/www/html/index.html
```

BRCLIENT에 httpd를 유지하는 실습이라면:

```bash
echo "<h1> BRCLIENT PAGE </h1>" > /var/www/html/index.html
```

각 VM에서:

```bash
ip addr
ip route
hostname
systemctl status httpd
curl http://localhost
```

BRCLIENT에서 본사 서버로 요청하는 예시:

```bash
curl -v http://192.0.2.111/
```

서버에서 `/var/log/httpd/access_log`의 요청 기록을 대조하면 실제 응답 대상을 구분하는 데 도움이 된다. 서버별 페이지 식별자와 로그를 함께 확인하는 것이 화면만 보는 것보다 정확하다. BRCLIENT가 클라이언트 전용이라면 복제된 httpd는 필요에 따라 중지한다.

## 11. 네트워크 및 서비스 점검 순서

![주소와 VMnet, 라우팅, 방화벽, HTTP 응답을 순서대로 확인하는 장애 점검 흐름](../../images/kt-cloud-bootcamp-20260514/diagnostics.svg)

| 단계 | 확인 항목 |
| --- | --- |
| 1 | 출발지 IP, Prefix, 목적지 주소 |
| 2 | VMnet 및 인터페이스, ARP |
| 3 | 다른 서브넷이라면 Gateway와 양방향 Routing Table |
| 4 | NAT가 필요한 경로의 변환 상태, 방화벽 |
| 5 | httpd 서비스, 포트, 실제 HTTP 응답 및 로그 |

```text
show ip interface brief
show ip route
show ip arp
```

```bash {class="copy-code"}
ip addr
ip route
ip neigh
ss -lntp
systemctl status httpd
systemctl status firewalld
```

라우터 명령과 Linux 명령은 실행 위치가 다르다. 위 명령 목록은 점검용 예시이며 모든 결과를 당일 확인했다는 의미는 아니다.

## 12. AWS 인프라와의 연결

| 실습 구성 | AWS 관련 개념 |
| --- | --- |
| HQ·BR1 LAN | VPC 내부 Subnet |
| Static Route / Default Route | Route Table Destination / Target |
| 외부망 방향 Gateway | Internet Gateway 및 NAT Gateway |
| Static NAT의 고정 외부 주소 | Elastic IP |
| Dynamic PAT | Public NAT Gateway의 외부 연결 변환 |
| VM의 가상 디스크 | EBS |
| 서버 방화벽 | OS 방화벽, Security Group 및 NACL |

AWS에서는 가상 라우터의 IOS를 직접 설정하는 대신 서브넷에 연결된 Route Table을 관리한다. Public NAT Gateway를 이용하는 대표적인 IPv4 구성에서는 Private Subnet이 NAT Gateway를 경유하고, Public NAT Gateway는 공인 주소 및 IGW 경로를 이용한다. NAT Gateway는 외부에서 내부 서버로 새로운 연결을 개시하기 위한 공개 진입점이 아니다. 위 AWS 대응 관계는 개념 비교이며 실제 서비스 구현과 GNS3 장비의 동작을 일대일로 동일시하지 않는다.

당일 실습은 본사·지사·인터넷 방향 환경과 웹서버 구성의 기반을 마련한 단계다. 개별 Static NAT 및 Dynamic PAT 매핑의 세부 설정과 전체 End-to-End 통신 검증은 다음 실습 기록에서 구분해 정리한다.

## 참고 자료

- [RFC 3022 - Traditional IP Network Address Translator](https://datatracker.ietf.org/doc/rfc3022/)
- [RFC 5737 - IPv4 문서화용 주소](https://datatracker.ietf.org/doc/rfc5737/)
- [GNS3 Documentation](https://docs.gns3.com/)
- [Apache HTTP Server Documentation](https://httpd.apache.org/docs/2.4/)
- [firewalld Documentation](https://firewalld.org/documentation/)
- [AWS VPC Route Tables](https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Route_Tables.html)
- [AWS NAT Gateways](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html)
