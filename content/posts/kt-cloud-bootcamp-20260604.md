---
title: "06.04 - Ansible 변수 관리, HAProxy 및 AWS 인프라 자동화"
date: 2026-12-04
draft: false
record_period: "학습일 2026.06.04"
description: "Inventory 변수와 OS별 nginx 배포, include_tasks, Jinja2 기반 HAProxy 구성, AWS CLI 인증 및 Ansible VPC·Subnet 생성 실습."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 4주차"]
record_type: "daily"
study_date: "2026-06-04"
tags: ["KT Cloud Bootcamp", "Ansible", "Nginx", "HAProxy", "Jinja2", "AWS", "VPC", "IaC", "Linux"]
---

앞선 학습에서는 Ansible로 파일과 서비스를 관리하고, Handler와 Facts를 이용해 서버별 작업을 분기했다. 이번에는 서버마다 다른 값과 설정을 Playbook에서 분리하고, 작업 파일 자체를 선택하는 구조로 개선했다. 이어서 nginx 웹서버 세 대와 HAProxy 한 대를 구성한 뒤 AWS API로 네트워크 자원을 생성했다.

당시 기록에 나타난 실행 결과와 이후 복습을 위해 보완한 예제는 구분한다. 실제 실습 IP, 계정명, 자원 ID, 인증정보는 공개하지 않는다. 아래 주소·이름·코드는 공개용 예시이며 기술 용어의 한국어 발음은 근사 표기다.

[부트캠프 4주차 학습기록](../kt-cloud-bootcamp-week-04/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. 학습 환경과 자동화 범위

![서버 설정부터 클라우드 자원 생성까지](../../images/kt-cloud-bootcamp-20260604/automation-roadmap.svg)

| 단계 | 대상 | 확인할 결과 |
| --- | --- | --- |
| 변수 분리 | Inventory와 그룹별 설정 | 호스트별 실제 변수값 |
| nginx | Rocky 2대, Ubuntu 2대 | 패키지·서비스·웹 루트 |
| 작업 분기 | OS별 task 파일 | 불필요한 skip 감소 |
| HAProxy | backend 3대, LB 1대 | 설정·헬스체크·HTTP |
| AWS | 로컬 제어 노드 | 인증·S3·VPC/Subnet |

Inventory(인벤토리)는 Ansible이 관리할 호스트와 그룹을 정의한 자료다. Playbook(플레이북)은 대상 호스트에 적용할 작업을 YAML 형식으로 표현한다. 앞선 수업까지의 자동화는 주로 SSH(Secure Shell)로 접속한 Linux 서버 내부를 관리했다. 마지막 AWS 실습은 운영체제가 아니라 클라우드 네트워크 자원 자체를 생성하는 방식이다.

## 2. Inventory 변수와 호스트 별칭

![그룹과 호스트 범위의 변수](../../images/kt-cloud-bootcamp-20260604/inventory-scope.svg)

Inventory의 호스트 이름과 실제 접속 주소를 분리하면 작업 대상의 의미를 명확하게 표현할 수 있다. 아래는 수업의 그룹 구성을 참고한 예시다.

```ini
[seoul]
seoul1 ansible_host=10.40.1.11
seoul2 ansible_host=10.40.1.13

[jeju]
jeju1 ansible_host=10.40.1.12
jeju2 ansible_host=10.40.1.14

[seoul:vars]
admin_username=lab_seoul
admin_uid=2101

[jeju:vars]
admin_username=lab_jeju
admin_uid=2102
```

`inventory_hostname`은 Inventory에 등록된 이름이고 `ansible_host`는 접속 주소를 지정하는 변수다. 별칭이 DNS 이름일 필요는 없다. UID(User Identifier, 유아이디)는 Linux 사용자 계정의 숫자 식별자이며, 비밀번호나 AWS 계정 ID와는 다른 개념이다.

사용자 생성처럼 시스템에 영향을 주는 작업은 기존 UID와 계정 사용 목적을 먼저 확인한다. 변수 확인만 할 때는 계정 생성 대신 다음 읽기 전용 명령이 적절하다.

```bash
ansible-inventory -i hosts.lst --graph
ansible-inventory -i hosts.lst --host seoul1
ansible seoul -i hosts.lst -m ansible.builtin.debug -a 'var=admin_username'
```

Inventory 출력에 접속 비밀번호 등 민감 변수가 들어갈 수도 있으므로 공유 로그에는 필요한 필드만 남긴다.

## 3. group_vars와 host_vars

그룹 단위 공통 설정과 호스트별 예외를 분리하면 Inventory 파일에 모든 값을 작성하지 않아도 된다.

```text
lab/
├── hosts.lst
├── test2.yml
├── vars1.yml
├── vars2.yml
├── group_vars/
│   ├── seoul.yml
│   └── jeju.yml
└── host_vars/
    └── seoul1.yml
```

```yaml
# group_vars/seoul.yml
admin_file: seoulfile
```

```yaml
# group_vars/jeju.yml
admin_file: jejufile
```

```yaml
# host_vars/seoul1.yml (보완 예시)
node_label: seoul-primary
```

`group_vars`와 `host_vars`는 Ansible의 기본 변수 플러그인이 읽는 정해진 디렉터리명이다. 파일 이름은 대상 그룹 또는 호스트 별칭과 맞춘다. Inventory와 Playbook 위치에 따라 변수 검색 경로가 달라질 수 있으므로 디렉터리를 함께 버전 관리한다.

수업에서는 `test2.yml`에서 `admin_file`을 파일명에 대입했다. 서울 그룹 두 대에 seoulfile.txt, 제주 그룹 두 대에 jejufile.txt가 존재하는 것을 확인한 기록이 있다. 아래는 원본의 root 홈 파일 생성 대신 전용 실습 디렉터리를 사용한 복습 예제다.

```yaml
- name: Manage group-specific study files
  hosts: all
  become: true
  tasks:
    - name: Create a dedicated lab directory
      ansible.builtin.file:
        path: /var/tmp/ansible-lab
        state: directory
        owner: root
        group: root
        mode: '0755'
    - name: Set group-specific content
      ansible.builtin.copy:
        dest: "/var/tmp/ansible-lab/{{ admin_file }}.txt"
        content: "Group file: {{ admin_file }}\n"
        mode: '0644'
```

파일 존재만 필요한 경우 `file: state=touch`를 쓸 수 있지만 시간 속성이 갱신될 수 있다. 내용을 정해 놓고 반복 실행 결과를 비교하려면 `copy`를 이용하는 편이 명확하다. 실행 전에는 변수값이 경로 구분자나 예상하지 않은 파일명을 포함하지 않는지 확인한다.

## 4. 변수 우선순위와 vars_files

![이번 실습에서 사용한 변수 우선순위의 일부](../../images/kt-cloud-bootcamp-20260604/variable-precedence.svg)

수업에서는 Inventory에 직접 정의한 값과 group_vars의 값이 겹쳤을 때 Inventory 값이 적용되는 경우를 확인했다. 단, 이를 모든 Inventory 변수에 대해 성립하는 규칙으로 외우면 안 된다. Inventory 그룹 변수와 Inventory 호스트 변수의 우선순위가 다르며, group_vars 파일은 단순 INI 그룹 선언보다 높은 순위에 있을 수 있다.

| 위치 | 적용 범위 | 사용 목적 |
| --- | --- | --- |
| Inventory 그룹 변수 | 그룹 | 짧은 기본값 |
| group_vars | 그룹 | 공통 정책·환경별 설정 |
| Inventory 호스트 변수 / host_vars | 호스트 | 개별 예외 |
| Play 내부 vars | 해당 Play | 그 작업에 필요한 설정 |
| vars_files | 불러오는 Play | 긴 공통 변수 파일 |
| extra vars (-e) | 실행 전체 | 의도적인 실행 시점 재정의 |

표는 전체 우선순위 목록이 아니라 이번에 사용한 위치의 비교다. 같은 레벨의 그룹이 여러 개면 그룹 계층, 로딩 순서, 우선순위 설정도 고려해야 한다. extra vars는 강한 우선순위를 가지므로 배포 환경이나 권한 관련 변수를 임의로 덮어쓰지 않는다.

```yaml
# vars1.yml
web_port: 80
web_package: nginx
```

```yaml
# test1.yml
- name: Read variables
  hosts: all
  gather_facts: false
  vars_files:
    - vars1.yml
  vars:
    deployment_stage: lab
  tasks:
    - ansible.builtin.debug:
        msg: "{{ inventory_hostname }} uses {{ web_package }}:{{ web_port }}"
```

`debug: var=...`는 변수값 자체를 확인할 때, `debug: msg=...`는 여러 값을 조합한 메시지를 출력할 때 사용한다. 환경변수, 등록 결과, 목록 등 데이터 유형도 중요하다. YAML 리스트는 인덱스 0부터 접근하되 빈 목록을 가정하지 않는다.

```yaml
- name: Demonstrate nested values
  hosts: localhost
  connection: local
  gather_facts: false
  vars:
    packages:
      - nginx
      - haproxy
  tasks:
    - ansible.builtin.debug:
        msg: "{{ packages[0] }}"
      when: packages | length > 0
```

## 5. Facts로 Rocky와 Ubuntu 구분

![배포판별 패키지 관리자와 기본 웹 루트](../../images/kt-cloud-bootcamp-20260604/os-webroots.svg)

Facts(팩츠)는 관리 대상의 운영체제, 네트워크, 메모리 등 수집된 정보다. `gather_facts: true`를 사용하면 기본적으로 setup 모듈을 통해 호스트 정보를 수집한다. 이전 수업의 `ansible_distribution`과 같은 최상위 변수도 사용할 수 있지만 설정에 따라 Facts 주입이 비활성화될 수 있으므로 신규 예시에서는 `ansible_facts['distribution']`을 사용한다.

| 대상 | 패키지 관리자 | 실습 당시 기본 웹 루트 |
| --- | --- | --- |
| Rocky Linux | dnf | /usr/share/nginx/html |
| Ubuntu | apt | /var/www/html |

```bash
ansible all -i hosts.lst -m ansible.builtin.setup -a 'filter=ansible_distribution'
```

`nginx`(엔진엑스)는 HTTP 웹서버이자 리버스 프록시로도 사용할 수 있다. `httpd`는 Rocky 계열에서 Apache HTTP Server 패키지나 서비스에 쓰이는 이름이다. 둘 다 같은 포트로 기본 설정되어 있다면 동시에 바인딩하지 못할 수 있다. 설치 전 `ss -ltnp`로 기존 리스너를 확인하고 필요하면 승인된 서비스 전환을 계획한다.

```yaml
- name: Install nginx according to distribution
  hosts: all
  become: true
  gather_facts: true
  tasks:
    - name: Support only the tested distributions
      ansible.builtin.assert:
        that:
          - ansible_facts['distribution'] in ['Rocky', 'Ubuntu']
    - name: Rocky package
      ansible.builtin.dnf:
        name: nginx
        state: present
      when: ansible_facts['distribution'] == 'Rocky'
    - name: Ubuntu package
      ansible.builtin.apt:
        name: nginx
        state: present
        update_cache: true
        cache_valid_time: 3600
      when: ansible_facts['distribution'] == 'Ubuntu'
    - name: Start nginx
      ansible.builtin.service:
        name: nginx
        state: started
        enabled: true
```

위 코드는 설치 구조를 설명하는 보완 예시다. 실제 수업 Playbook은 OS마다 설치 및 서비스 작업을 여러 개로 나누었다. apt 목록 갱신과 패키지 설치는 다른 동작이다. 운영 서버에서 단순 설치가 목적이라면 전체 패키지를 무조건 upgrade하지 않는다.

실제 수업의 최초 nginx 실행 결과는 다음과 같이 기록되어 있다.

| 호스트 종류 | ok | changed | failed | skipped |
| --- | ---: | ---: | ---: | ---: |
| Rocky 2대 각각 | 3 | 2 | 0 | 3 |
| Ubuntu 2대 각각 | 4 | 1 | 0 | 2 |

`ok`는 성공한 task 수이고 `changed`는 그중 변경이 보고된 task 수다. `skipped`는 조건을 충족하지 않아 실행하지 않은 작업이며 자체가 실패는 아니다. 다만 패키지 설치 결과와 실제 HTTP 응답은 구분한다.

## 6. 웹 루트 확인과 권한 문제

![리다이렉션과 sudo tee의 파일 열기 권한](../../images/kt-cloud-bootcamp-20260604/redirection.svg)

실습 중 Ubuntu의 index 페이지를 바꿀 때 사용했던 경로가 Rocky에서 실제 응답 페이지와 일치하지 않았다. 배포판별 패키지 기본값이 다르기 때문이다. 웹 루트(Document Root, 도큐먼트 루트)는 HTTP 요청에 대한 정적 파일을 찾는 디렉터리다. 기본값은 설치 방식과 활성 server block에 따라 달라질 수 있다.

```bash
sudo nginx -T
sudo ss -ltnp
curl -fsS http://127.0.0.1/
```

`nginx -T`는 읽은 설정 전체를 출력하므로 내부 호스트명과 경로가 포함될 수 있다. 운영 로그에 그대로 공개하지 않는다. `root`, `index`, `server_name`, `listen` 및 include 파일을 확인한다. 단순히 /var/www/html에 파일이 존재한다는 이유로 해당 파일이 실제 서비스되는 것은 아니다.

실습에서 발생한 다른 문제는 셸 리다이렉션 권한이었다.

```bash
# 일반 사용자에게 대상 파일 쓰기 권한이 없다면 실패
sudo echo "LAB" > /var/www/html/index.html

# 쓰기 작업 자체를 권한 상승하여 실행
printf '%s\n' 'LAB' | sudo tee /var/www/html/index.html
```

첫 명령에서 `sudo`는 echo 실행에만 적용되고 `>`는 현재 셸이 파일을 열기 때문에 Permission denied가 발생할 수 있다. tee는 표준 입력을 화면과 파일로 복제하는 명령이며 sudo tee는 파일 열기 동작도 권한 상승된 프로세스가 수행한다.

두 번째 명령은 기존 내용을 덮어쓴다. 실제 서비스 파일에 사용하기 전에 올바른 경로인지, 백업이 필요한지 확인한다. 복습은 별도 VM에서 진행하고 운영에서는 Ansible copy나 template로 파일 권한과 변경 여부를 함께 관리한다.

## 7. get_url로 외부 콘텐츠 배포

![관리 대상에서 다운로드하고 파일 검증하는 흐름](../../images/kt-cloud-bootcamp-20260604/download-flow.svg)

`get_url`은 HTTP/HTTPS 등으로 파일을 받아 대상 호스트에 저장하는 모듈이다. 보통 Ansible 제어 노드가 아니라 관리 대상 서버에서 네트워크 요청을 수행한다. 관리 노드에서 접속되는 주소가 모든 대상에서도 접속된다고 가정하면 안 된다.

원본에서는 외부 웹페이지를 받아 nginx의 index.html에 저장했고 화면에 외부 페이지 내용이 나타난 사례가 기록되어 있다. 이는 웹페이지 응답 본문을 파일로 배포한 것이며 외부 사이트 전체를 복제한 것이 아니다. 이미지·CSS·JS가 절대 또는 상대 경로를 사용하면 별도 요청이 필요할 수 있다.

아래는 승인된 HTTPS 배포 파일과 SHA-256 값을 사전에 제공받는 구조의 예시다. artifact_url, artifact_sha256은 실제 배포 담당자가 제공해야 하며 아래 태스크만 실행해 외부 파일을 임의로 받아서는 안 된다.

```yaml
- name: Deploy approved static content
  ansible.builtin.get_url:
    url: "{{ artifact_url }}"
    dest: "{{ web_root }}/index.html"
    checksum: "sha256:{{ artifact_sha256 }}"
    validate_certs: true
    owner: root
    group: root
    mode: '0644'
```

| 실패 증상 | 조사 범위 |
| --- | --- |
| 이름 해석 오류 | 대상 DNS, 검색 도메인 |
| 연결 timeout | 라우팅, 프록시, 방화벽, 목적지 포트 |
| TLS 오류 | CA 인증서, 호스트명, 시간 |
| 체크섬 불일치 | 승인 Artifact와 원본 변경 |
| Permission denied | 대상 디렉터리·권한 상승 |
| HTTP 화면 불변 | 웹 루트, virtual host, 캐시 |

`dest`에 디렉터리만 지정하면 내려받은 이름이 사용될 수 있다. index.html처럼 원하는 파일명을 명시하면 모호성이 줄어든다. URL의 변경 가능한 콘텐츠는 검증 없이 운영에 배포하지 않는다.

## 8. 반복되는 when을 include_tasks로 줄이기

![지원 OS 검증 후 작업 파일 선택](../../images/kt-cloud-bootcamp-20260604/include-dispatch.svg)

`when`은 호스트별로 task 실행 조건을 평가한다. OS별로 5개 작업이 있고 서로 다른 OS가 각각 200대라면 잘못된 분기 쪽에서 각 1,000개씩 skip이 기록될 수 있다. skip은 실패가 아니지만 반복 조건이 늘어나면 로그에서 중요한 실패를 찾기 어려워진다. 이 숫자는 설명용 산술 예시이며 실제 벤치마크는 아니다.

첫 개선은 다음처럼 동적 포함을 사용한 것이다.

```yaml
tasks:
  - ansible.builtin.include_tasks: rocky.yml
    when: ansible_facts['distribution'] == 'Rocky'
  - ansible.builtin.include_tasks: ubuntu.yml
    when: ansible_facts['distribution'] == 'Ubuntu'
```

`include_tasks`(인클루드 태스크)는 실행 중 조건이나 변수에 따라 task 목록을 불러오는 동적 포함 기능이다. 위 구조에서는 각 호스트에 해당하지 않는 include 작업 하나가 남는다. 실제 수업에서도 네 서버 모두 skipped=1로 기록되었다.

두 번째 개선은 실행할 파일 이름을 하나로 결정한 뒤 한 번만 포함하는 구조다. 원본에는 Rocky·Ubuntu 이외의 기본 파일명을 선택하는 식이 있었지만 지원하지 않는 배포판을 자동으로 처리한다고 가정하면 안 된다. 아래 보완 예시는 허용 목록과 명시적인 오류 처리를 사용한다.

```yaml
- name: Configure backend servers
  hosts: backendweb
  become: true
  gather_facts: true
  vars:
    task_map:
      Rocky: rocky.yml
      Ubuntu: ubuntu.yml
    web_roots:
      Rocky: /usr/share/nginx/html
      Ubuntu: /var/www/html
  tasks:
    - name: Reject unsupported distributions
      ansible.builtin.assert:
        that:
          - ansible_facts['distribution'] in task_map
    - name: Select one task file
      ansible.builtin.include_tasks:
        file: "{{ task_map[ansible_facts['distribution']] }}"
    - name: Start service
      ansible.builtin.service:
        name: nginx
        state: started
        enabled: true
```

```yaml
# rocky.yml
- name: Install nginx on Rocky
  ansible.builtin.dnf:
    name: nginx
    state: present
```

```yaml
# ubuntu.yml
- name: Install nginx on Ubuntu
  ansible.builtin.apt:
    name: nginx
    state: present
    update_cache: true
    cache_valid_time: 3600
```

이 구조는 OS 분기를 한 지점에서 관리하고 이후 공통 작업을 공유한다. 파일 이름을 임의 문자열로 조합하면 존재하지 않는 파일을 찾거나 의도하지 않은 파일을 포함할 수 있으므로 지원 OS와 파일의 대응을 고정했다. 조건의 실행 비용이 줄 수 있지만 실측 시간 개선을 보장하지 않는다.

| 방식 | 실제 기록 또는 해석 |
| --- | --- |
| 각 task에 when | Rocky skipped=3, Ubuntu skipped=2 |
| 두 include + when | 각 호스트 skipped=1 |
| 선택된 파일 하나 include | 후반 실습 skipped=0 |

## 9. 패키지 제거와 대상 범위 문제

실습에는 기존 nginx를 삭제하고 다시 구성하는 과정도 있었다. `state: absent`는 지정 패키지가 존재하지 않는 상태를 목표로 한다. Debian 계열의 purge는 설정 파일까지 제거할 수 있고 autoremove는 더 이상 필요하지 않다고 판단되는 의존 패키지를 정리한다. 운영에서는 영향 범위를 사전에 검토한다.

| 오류 | 원인 범위 | 안전한 조치 |
| --- | --- | --- |
| Unsupported parameter | 모듈 옵션 오타 또는 버전 차이 | ansible-doc과 syntax 검사 |
| dpkg lock-frontend | 다른 apt/dpkg 프로세스 사용 중 | 정상 종료 대기, lock_timeout |
| nginx service not found | 미설치·이미 제거·잘못된 대상 | 그룹과 서비스 상태 확인 |
| nginx 재구성 중 80 포트 충돌 | 다른 웹서버 또는 프로세스 | ss로 리스너 조사 |

> [!WARNING]
> Ubuntu 자동 업데이트 프로세스가 패키지 잠금을 보유해 삭제 작업이 실패한 사례가 있었다. 잠금 파일 자체를 지우거나 업데이트 프로세스를 무조건 종료하면 패키지 데이터베이스의 정합성을 해칠 수 있다.

```bash {class="copy-code"}
ps -ef | grep '[u]nattended'
sudo lsof /var/lib/dpkg/lock-frontend
systemctl status nginx --no-pager
```

서비스 부재 오류를 무조건 ignore_errors로 숨기지 않는다. 먼저 역할에 맞는 호스트만 선택하는 것이 중요하다. 제거 Playbook은 `hosts: backendweb`으로 제한하고 LB 그룹은 별도로 관리한다. 제거 전에는 `--list-hosts`를 사용해 대상 범위를 검토한다.

## 10. HAProxy와 L4/L7 로드밸런싱

![클라이언트에서 HAProxy와 세 웹서버로 연결](../../images/kt-cloud-bootcamp-20260604/lb-topology.svg)

Load Balancer(로드밸런서, 부하분산기)는 여러 backend 서버 중 요청을 처리할 대상을 선택하는 역할이다. HAProxy(에이치에이프록시)는 이 역할을 구현하는 소프트웨어다. 부하분산 자체와 고가용성(High Availability, HA)은 같은 의미가 아니다. LB가 한 대라면 LB가 단일 장애점(Single Point of Failure, SPOF)으로 남을 수 있다.

![L4와 L7의 분산 판단 기준](../../images/kt-cloud-bootcamp-20260604/l4-l7.svg)

| 구분 | L4 | L7 |
| --- | --- | --- |
| 계층 | 전송 계층 | 응용 계층 |
| 주요 단위 | TCP 연결 등 | HTTP 요청 등 |
| 판단 정보 | 주소·포트 등 | Host·Path·Header 등 |
| HAProxy 예시 | mode tcp | mode http |
| 사례 | TCP 서비스 분산 | /api와 /static 분리 |

L4에서 UDP 지원 여부는 제품과 구현 방식에 따라 다르다. HAProxy의 일반적인 mode tcp 설정을 모든 UDP 서비스에 그대로 적용할 수 있다는 의미가 아니다. L7 라우팅은 해당 HTTP 정보를 해석할 수 있는 위치에서 가능하다. TLS가 종단되지 않으면 암호화된 HTTP 경로나 헤더를 직접 확인할 수 없다.

원본 실습은 compute1~3에 nginx, compute4에 HAProxy를 설치한 단일 LB 구성이다. 실제 backend 통신에 사용한 주소 대역과 브라우저에서 접근하는 주소 대역이 달랐다. 다음 예시는 실제 주소 대신 다른 실습용 주소를 사용한다.

```ini
[backendweb]
compute1 ansible_host=10.40.1.11 backend_addr=10.40.1.11
compute2 ansible_host=10.40.1.12 backend_addr=10.40.1.12
compute3 ansible_host=10.40.1.13 backend_addr=10.40.1.13

[loadbalancer]
compute4 ansible_host=10.40.1.14
```

LB에서 실제로 backend_addr에 접속 가능한지 확인해야 한다. 관리 접속 주소와 서비스 주소가 다를 수 있으므로 명시적 변수를 별도로 두었다.

## 11. Jinja2 템플릿으로 서버별 페이지 생성

![Inventory 값에서 서버 목록이 포함된 설정 파일까지](../../images/kt-cloud-bootcamp-20260604/jinja-render.svg)

Jinja2(진자투)는 변수와 제어문을 사용해 텍스트를 생성하는 템플릿 엔진이다. `{{ ... }}`는 표현식 결과를 출력하고 `{% ... %}`는 반복이나 분기 같은 제어문이다. Ansible template 모듈은 제어 노드에서 템플릿을 렌더링해 대상 파일을 배포한다.

```html
<!-- index.j2 -->
<!doctype html>
<html lang="ko">
  <meta charset="utf-8">
  <title>Backend node</title>
  <h1>{{ inventory_hostname | e }}</h1>
  <p>{{ ansible_facts['distribution'] | e }}</p>
  <p>{{ backend_addr | e }}</p>
</html>
```

```yaml
- name: Deploy node-specific page
  ansible.builtin.template:
    src: index.j2
    dest: "{{ web_roots[ansible_facts['distribution']] }}/index.html"
    owner: root
    group: root
    mode: '0644'
```

수업에서는 노드 이름, Linux 배포판, IP 주소를 웹페이지에 표시하도록 구성했다. 실제 운영 서비스에 내부 IP·호스트명·배포판을 외부에 그대로 공개하는 것은 피한다. 이 예시는 격리된 학습망에서 요청이 어떤 backend로 전달됐는지 식별하려는 목적이다.

`groups['backendweb']`은 Inventory에 등록된 호스트 이름 목록이다. 호스트 이름이 IP 자체인 원본 환경에서는 직접 server 줄에 사용할 수 있었지만 별칭을 사용하면 DNS가 해석하지 못할 수 있다. `hostvars[host]`를 이용해 명시적으로 서비스 주소를 가져오는 것이 안전하다.

## 12. HAProxy 설정 파일 구성

Frontend(프런트엔드)는 요청이 들어오는 부분이고 Backend(백엔드)는 요청을 전달할 서버 그룹이다. defaults는 여러 proxy에 공통으로 적용할 설정, global은 프로세스 수준의 설정이다. 다음은 기존 설정 파일을 그대로 대체하기 위한 완제품이 아니라 실습 구조를 재현하는 최소 HTTP 구성 예시다.

```text
global
    maxconn 256

defaults
    mode http
    timeout connect 5s
    timeout client 30s
    timeout server 30s

frontend web_in
    bind :80
    default_backend web_pool

backend web_pool
    balance roundrobin
{% for host in groups['backendweb'] %}
    server {{ host }} {{ hostvars[host]['backend_addr'] }}:80 check
{% endfor %}
```

Round Robin(라운드 로빈)은 이용 가능한 서버에 순환 방식으로 작업을 배분하는 알고리즘이다. 동시 연결, 가중치, 재시도, 세션 지속 정책 등으로 인해 브라우저 새로고침에서 항상 같은 순서가 관측되는 것은 아니다.

위 템플릿이 예제 Inventory로 렌더링되면 다음 세 줄이 나온다.

```text
server compute1 10.40.1.11:80 check
server compute2 10.40.1.12:80 check
server compute3 10.40.1.13:80 check
```

원본에서는 `loop.index`로 web1, web2, web3 이름을 생성했다. 목록 순서가 달라지면 번호가 바뀔 수 있으므로 여기서는 유효한 고정 호스트 이름을 사용했다. 실제 설정에 들어갈 이름과 주소는 Inventory에서 검증한다.

## 13. HAProxy 구성 검증과 Handler

수업에서는 HAProxy를 설치하고 템플릿을 배포한 후 서비스 재시작을 실행했다. 처음에는 systemd 모듈에 `stste`라는 잘못된 옵션을 입력해 실패했고, `state`로 수정한 후 failed=0, skipped=0을 확인했다.

운영에서는 후보 설정을 검증한 뒤 변경이 있을 때만 Handler를 실행하는 편이 좋다. 아래 예시는 Ubuntu LB와 설치된 HAProxy 실행 경로를 전제로 한다.

```yaml
- name: Configure load balancer
  hosts: loadbalancer
  become: true
  gather_facts: true
  tasks:
    - name: Verify lab load balancer OS and backend list
      ansible.builtin.assert:
        that:
          - ansible_facts['distribution'] == 'Ubuntu'
          - groups['backendweb'] | length > 0
    - name: Install HAProxy
      ansible.builtin.apt:
        name: haproxy
        state: present
        update_cache: true
        cache_valid_time: 3600
    - name: Deploy checked configuration
      ansible.builtin.template:
        src: my_haproxy.j2
        dest: /etc/haproxy/haproxy.cfg
        owner: root
        group: root
        mode: '0644'
        backup: true
        validate: '/usr/sbin/haproxy -c -f %s'
      notify: Reload HAProxy
    - name: Ensure HAProxy is running
      ansible.builtin.service:
        name: haproxy
        state: started
        enabled: true
  handlers:
    - name: Reload HAProxy
      ansible.builtin.service:
        name: haproxy
        state: reloaded
```

`validate`는 임시 후보 설정 파일을 검사한다. `%s`에는 임시 경로가 전달되므로 현재 운영 파일만 검사하는 명령과 다르다. 구문 검사 성공은 백엔드 접속 성공이나 무중단 reload를 보장하지 않는다. 서비스 유닛이 reload를 지원하는지도 배포 전에 확인한다.

Handler(핸들러)는 변경된 task의 notify에 의해 실행되는 후속 작업이다. 여러 task가 같은 Handler를 예약해도 일반적으로 같은 실행 시점에는 한 번만 수행된다. 배포 후 검증 task가 Handler 적용보다 앞에 있으면 이전 설정을 검사할 수 있으므로 필요한 경우 flush_handlers의 실행 순서까지 고려한다.

## 14. 로드밸런서 연결과 상태 확인

![TCP 연결부터 최종 HTTP 응답까지의 검증 범위](../../images/kt-cloud-bootcamp-20260604/health-checks.svg)

수업 기록에서 compute4의 브라우저 접속은 compute3의 nginx 페이지를 반환했고, HAProxy 통계 페이지에서는 web1·web2·web3 모두 UP, active backend 3개를 확인했다. 두 번째 서버 페이지가 즉시 보이지 않는 현상만으로 backend가 누락됐다고 결론 내릴 수 없었다.

Health Check(헬스 체크)는 LB가 backend의 상태를 판단하는 시험이다. 일반적인 server 줄의 check는 기본적으로 TCP 접속 가능 여부를 확인한다. HTTP 상태나 내용까지 확인하려면 HTTP 기반 검사를 별도로 구성한다.

```text
backend web_pool
    balance roundrobin
    option httpchk GET /
    http-check expect status 200
    server compute1 10.40.1.11:80 check
    server compute2 10.40.1.12:80 check
    server compute3 10.40.1.13:80 check
```

위는 상태 코드 검사 보완 예시다. 운영에서는 실제 애플리케이션의 readiness 경로와 정책을 정해야 한다. 단순 200 응답이 데이터베이스·캐시 등 모든 의존 서비스 정상 상태를 보장하지는 않는다.

LB에서 각 backend를 확인하고 클라이언트에서 LB 응답을 확인한다. 다음 명령은 격리된 실습 주소를 전제로 하며 반복 요청은 부하 테스트가 아니다.

```bash
# LB 노드에서
curl -fsS --connect-timeout 3 http://10.40.1.11/
curl -fsS --connect-timeout 3 http://10.40.1.12/
curl -fsS --connect-timeout 3 http://10.40.1.13/

# 클라이언트에서
for i in 1 2 3 4 5 6; do
  curl -fsS --connect-timeout 3 http://10.40.1.14/ || break
done
```

| 검증 | 증명하는 내용 |
| --- | --- |
| haproxy -c -f | 설정 구문·일부 의미 검사 |
| systemctl is-active | 프로세스 서비스 상태 |
| backend 직접 curl | LB에서 웹서버까지 HTTP |
| stats UP | 설정된 헬스체크 기준 상태 |
| LB 경유 curl | 실제 사용자 경로의 응답 |

> [!WARNING]
> 원본의 stats 경로는 /haproxy?stats였다. 운영에서 통계 페이지를 공개 서비스 frontend에 인증 없이 노출하면 내부 서버 상태와 트래픽 정보가 노출될 수 있다. 별도 관리 주소, 인증·접근 제어 또는 안전한 모니터링 수집 경로를 사용한다. 수업에서는 방화벽을 일시 중지했지만 실제 운영에서는 필요한 출발지·목적지·포트만 허용한다.

## 15. 로컬 환경 정리와 역할 기반 대상 지정

AWS 실습 전 nginx와 HAProxy를 제거했다. 처음에는 nginx 제거 Playbook에 hosts: all을 지정해 nginx를 설치하지 않은 compute4에서 service not found가 발생했다. compute1~3의 nginx 삭제는 수행되었고 이후 loadbalancer만 지정한 HAProxy 제거 작업은 failed=0, skipped=0으로 기록되었다.

> [!NOTE]
> 이 사례의 핵심은 개별 명령의 성공 여부보다 역할별 작업 범위다. 패키지 설치 Playbook과 제거 Playbook은 가능한 한 동일한 Inventory 그룹을 사용한다. 운영 환경에서는 삭제보다 중지와 트래픽 차단을 먼저 고려하고 의존성·설정 백업·롤백 경로를 점검한다.

```bash
ansible-playbook -i hosts.lst remove_nginx.yml --list-hosts
ansible-playbook -i hosts.lst remove_haproxy.yml --list-hosts
```

위 명령은 대상만 표시한다. 실제 패키지 제거는 별도 변경 승인 이후 실행한다. 정리 후에도 포트, 패키지, 서비스, 설정 파일 잔존 여부를 서로 분리해 확인한다.

## 16. AWS 환경에서의 두 가지 Ansible 사용 방식

![SSH를 통한 서버 구성과 SDK를 통한 클라우드 자원 제어](../../images/kt-cloud-bootcamp-20260604/aws-api.svg)

AWS(Amazon Web Services)에서 Ansible을 쓰는 방식은 이미 생성된 EC2 서버에 접속하여 설정하는 방법과 AWS API를 호출하여 인프라 리소스 자체를 관리하는 방법으로 나눌 수 있다.

| 구분 | 서버 내부 구성 | AWS 자원 관리 |
| --- | --- | --- |
| 통신 | SSH 등 | HTTPS API |
| 실행 환경 | 관리 대상 OS | SDK가 설치된 실행 호스트 |
| 인증 | SSH 키·접속 계정 | IAM 역할·AWS 자격 증명 |
| 예 | nginx 패키지·설정 | VPC·Subnet·EC2 |
| 검증 | 서비스·포트·HTTP | 자원 ID·상태·관계 |

API(Application Programming Interface, 에이피아이)는 프로그램이 서비스 기능을 호출하는 인터페이스다. SDK(Software Development Kit, 에스디케이)는 해당 API 호출을 편리하게 만드는 개발 도구 묶음이다.

Terraform은 선언형 구성, 자원 수명주기, 의존 관계 및 State를 중심으로 인프라를 관리한다. Ansible도 AWS 컬렉션을 통해 인프라 자원을 관리할 수 있으므로 두 도구를 단순히 API 도구와 SSH 도구로 구분해서는 안 된다. 팀에서 동일 자원을 두 도구가 중복 관리하면 상태 충돌이나 예상치 못한 변경이 생길 수 있어 관리 책임을 명확히 해야 한다.

## 17. AWS CLI 인증과 S3 연결 확인

![AWS 인증과 SDK 실행 환경의 연결](../../images/kt-cloud-bootcamp-20260604/aws-credentials.svg)

CLI(Command Line Interface, 씨엘아이)는 터미널에서 명령으로 서비스를 제어하는 인터페이스다. IAM(Identity and Access Management, 아이앰)은 AWS 인증 주체와 권한을 관리하는 서비스다. 수업에서는 IAM 사용자의 액세스 키를 발급해 관리 노드에서 aws configure로 설정했다. 실제 키 및 계정 정보는 기록하지 않는다.

현재 운영에서는 장기 키를 생성하기보다 조직에서 승인된 IAM 역할 또는 IAM Identity Center(구 AWS SSO)를 통한 임시 자격 증명을 우선 고려한다. SSO(Single Sign-On)는 한 인증 세션으로 허가된 서비스에 접근하는 방식이다.

```bash
# 조직이 허용한 Identity Center 환경에서만
aws configure sso --profile lab
aws sso login --profile lab
aws sts get-caller-identity --profile lab
aws configure list --profile lab
```

STS(Security Token Service, 에스티에스)는 임시 보안 자격 증명을 제공하는 서비스다. get-caller-identity는 호출자 계정과 ARN 등 인증 주체를 보여준다. 이 호출이 성공해도 VPC 생성 권한까지 존재한다는 뜻은 아니다. ARN(Amazon Resource Name)은 AWS 자원을 식별하는 이름이다.

수업에서는 S3(Simple Storage Service, 에스쓰리) 버킷 생성·목록 조회·삭제를 실행해 API 접근을 확인했다. 버킷은 객체 저장 공간의 논리적 컨테이너다. 실제 수업 기록에는 테스트 버킷 삭제가 명시돼 있다. 아래는 조회만 수행하는 예시다.

```bash
aws s3 ls --profile lab
aws ec2 describe-vpcs --profile lab --region us-west-2 \
  --query 'Vpcs[].{Cidr:CidrBlock,State:State}'
```

조회도 AWS API 호출이므로 실제 인증 환경을 사용한다. 생성·삭제 테스트는 전용 실습 계정과 고유한 이름, 예산 한도를 확인한 뒤 진행한다. 운영 버킷에 rb --force를 사용하거나 인증 파일을 cat으로 출력하는 방식은 피한다. CLI 프로필과 region이 예상과 다른 경우 다른 환경에 자원이 생길 수 있다.

## 18. boto3 의존성과 Python 실행 환경

수업에서는 처음에 오래된 boto 라이브러리를 설치했다가 AWS 모듈에서 boto3 및 botocore를 import하지 못하는 오류가 발생했다. boto3 설치와 Python interpreter 지정 후 VPC/Subnet 작업을 진행했다. 라이브러리가 설치된 Python과 Ansible 모듈을 실행하는 Python이 다르면 동일 문제가 발생할 수 있다.

boto3는 AWS SDK for Python이며 botocore는 그 아래에서 서비스 정의, 요청 서명, API 호출 등의 공통 기능을 제공한다. AWS 컬렉션은 ansible-core와 별도로 설치될 수 있다. FQCN(Fully Qualified Collection Name)은 컬렉션을 포함한 모듈의 전체 이름이다.

다음은 시스템 Python에 sudo pip로 직접 설치하는 대신 별도 가상환경을 사용하는 보완 절차다. 설치할 Ansible과 컬렉션 버전은 해당 프로젝트의 호환 조건에 맞게 고정한다.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install ansible-core boto3
ansible-galaxy collection install amazon.aws
ansible --version
ansible-galaxy collection list
python -c 'import boto3, botocore; print(boto3.__version__, botocore.__version__)'
```

이 명령은 최신 버전을 무조건 운영에 설치하라는 의미가 아니다. requirements 파일로 검증한 버전을 고정하고 공급망 정책을 적용한다. 버전별 SDK 최소 요구사항은 설치된 amazon.aws 컬렉션의 문서에서 확인한다.

```bash
ansible-doc amazon.aws.ec2_vpc_net
ansible-doc amazon.aws.ec2_vpc_subnet
```

`hosts: localhost`, `connection: local`과 `ansible_python_interpreter: "{{ ansible_playbook_python }}"`을 함께 사용하면 관리 노드의 Ansible 실행 Python을 의도적으로 선택할 수 있다. 명시적 localhost가 Inventory에 들어 있을 때의 연결 설정도 확인한다. 원격 호스트에 AWS 모듈을 실행하도록 구성하면 SDK와 자격 증명이 필요한 위치가 달라진다.

## 19. VPC와 Subnet 생성 순서

![VPC 생성 결과의 ID를 Subnet 입력으로 전달](../../images/kt-cloud-bootcamp-20260604/vpc-subnet.svg)

VPC(Virtual Private Cloud, 브이피씨)는 AWS 리전 안에서 논리적으로 격리된 가상 네트워크다. Subnet(서브넷)은 VPC의 주소 범위를 나눠 하나의 Availability Zone(AZ, 가용 영역)에 속하도록 구성한 네트워크 구역이다. CIDR(Classless Inter-Domain Routing, 사이더)은 IP 주소와 prefix 길이를 사용해 주소 범위를 표현한다.

| 공개용 예시 | 범위 |
| --- | --- |
| VPC | 10.40.0.0/16 |
| Subnet | 10.40.1.0/24 |
| Subnet 소속 | 지정한 한 AZ |
| 연결 관계 | VPC ID를 Subnet 생성에 사용 |

/16은 IPv4 주소 65,536개, /24는 256개를 포함한다. AWS는 일반적인 IPv4 Subnet에서 처음 네 주소와 마지막 주소를 예약하므로 /24에서 인스턴스 등에 할당할 수 있는 주소 수는 일반적으로 251개다. 다른 VPC나 온프레미스와 연결할 예정이라면 CIDR 중복을 피해야 한다.

다음은 원본 Playbook의 구조를 공개용으로 다시 작성한 예시다. 실제 AWS 자원 생성 작업을 포함하므로 계정, 리전, 이름, IAM 권한, 과금 가능성을 검토하고 명시적으로 실행을 허용해야 한다. 기본적으로 실행을 차단하는 assert를 넣었다.

```yaml
- name: Provision lab network
  hosts: localhost
  connection: local
  gather_facts: false
  vars:
    ansible_python_interpreter: "{{ ansible_playbook_python }}"
    aws_region: us-west-2
    aws_profile_name: lab
    lab_vpc_cidr: 10.40.0.0/16
    lab_subnet_cidr: 10.40.1.0/24
  tasks:
    - name: Require explicit approval for resource changes
      ansible.builtin.assert:
        that:
          - allow_lab_create | default(false) | bool
          - expected_account is defined
          - lab_az is defined
    - name: Verify the intended AWS identity
      amazon.aws.aws_caller_info:
        profile: "{{ aws_profile_name }}"
        region: "{{ aws_region }}"
      register: identity
    - name: Stop on account mismatch
      ansible.builtin.assert:
        that:
          - identity.account | string == expected_account | string
    - name: Create or converge the VPC
      amazon.aws.ec2_vpc_net:
        profile: "{{ aws_profile_name }}"
        name: ansible-study-vpc
        cidr_block: "{{ lab_vpc_cidr }}"
        region: "{{ aws_region }}"
        state: present
        tags:
          Owner: study-lab
          Purpose: ansible-study
        purge_tags: false
      register: vpc_create_result
    - name: Require a VPC ID before creating subnet
      ansible.builtin.assert:
        that:
          - vpc_create_result.vpc.id is defined
    - name: Create or converge subnet
      amazon.aws.ec2_vpc_subnet:
        profile: "{{ aws_profile_name }}"
        vpc_id: "{{ vpc_create_result.vpc.id }}"
        cidr: "{{ lab_subnet_cidr }}"
        az: "{{ lab_az }}"
        region: "{{ aws_region }}"
        state: present
        tags:
          Name: ansible-study-subnet
          Purpose: ansible-study
        purge_tags: false
      register: subnet_create_result
    - name: Show only resource identifiers
      ansible.builtin.debug:
        msg:
          vpc_id: "{{ vpc_create_result.vpc.id }}"
          subnet_id: "{{ subnet_create_result.subnet.id }}"
```

이 예시는 생성 허용 변수를 기본 제공하지 않는다. 승인된 환경에서만 계정과 AZ를 지정한다. 예시의 lab 프로필은 인증 확인과 두 자원 변경 작업에 동일하게 전달하며, 실제 운영에서는 승인된 역할·프로필로 바꾼다. 실제 실행 전 컬렉션 버전별 반환 키와 옵션을 ansible-doc에서 확인한다. 기존 동일 이름 자원이나 중복 CIDR이 존재하면 새로 만들지 말고 일치 기준, 소유권, 수정 영향부터 확인한다.

## 20. register 결과와 장애 대응

`register`는 task 실행 결과를 변수에 저장한다. 다음 task가 앞선 작업의 결과를 사용할 수 있어 자원 ID를 복사해 붙일 필요가 없다. 이 변수는 실행 중의 호스트별 값이지 Terraform의 영속적인 State 파일이 아니다.

```yaml
# 구조 이해를 위한 합성 결과(실제 AWS ID 아님)
vpc_create_result:
  changed: true
  failed: false
  vpc:
    id: vpc-example
    state: available
```

`vpc_create_result.vpc.id`는 최상위 결과 안의 vpc 객체에 있는 id를 읽는다. 원본 실습에서는 Subnet 생성 단계에 등록 결과 변수가 undefined라는 오류가 발생했고 변수 이름의 오타 또는 참조 위치를 수정한 뒤 생성했다.

| 증상 | 조사 항목 |
| --- | --- |
| couldn't resolve module/action | amazon.aws 설치·컬렉션 경로 |
| Failed to import boto3/botocore | 실제 실행 Python·SDK 버전 |
| AccessDenied | 현재 주체·정책·서비스 권한 |
| ExpiredToken | 임시 자격 증명 세션 만료 |
| undefined variable | register 이름·실행 범위·skip 여부 |
| Invalid CIDR / overlap | VPC 포함 관계·기존 Subnet |
| 잘못된 리전 | profile·region·AZ 일치 여부 |

`changed: false`는 반드시 실패를 뜻하지 않는다. 이미 원하는 상태이거나 모듈이 변경을 수행하지 않은 경우일 수 있다. 반대로 failed=0만으로 자원 연결 관계까지 올바르다고 단정해서도 안 된다.

검증은 Playbook 결과 외에 AWS API로 자원을 재조회하는 단계가 필요하다.

```bash
aws ec2 describe-vpcs --profile lab --region us-west-2 \
  --filters Name=tag:Name,Values=ansible-study-vpc \
  --query 'Vpcs[].{Id:VpcId,Cidr:CidrBlock,State:State}'

aws ec2 describe-subnets --profile lab --region us-west-2 \
  --filters Name=tag:Name,Values=ansible-study-subnet \
  --query 'Subnets[].{Id:SubnetId,Vpc:VpcId,Cidr:CidrBlock,AZ:AvailabilityZone,State:State}'
```

수업에서는 AWS 콘솔에서 VPC와 Subnet의 Available 상태를 확인한 기록이 있다. 이 글의 새 Playbook을 실제 AWS 계정에 적용한 것은 아니다.

## 21. 네트워크 생성 이후의 운영 경계

VPC와 Subnet을 만들었다고 EC2 인스턴스나 인터넷 연결이 자동으로 완성되는 것은 아니다. Public Subnet은 인터넷 게이트웨이(IGW, Internet Gateway)로 가는 경로가 연결된 Subnet을 의미한다. IPv4 인터넷 통신에는 인스턴스의 공인 주소, 적절한 라우팅과 보안 정책도 필요하다. Security Group은 인스턴스 등 ENI에 적용되는 상태 기반 접근 제어이며 Network ACL은 Subnet 수준의 별도 접근 제어다.

| 자원 또는 조건 | 이번 수업 확인 범위 |
| --- | --- |
| VPC, Subnet | 생성 및 Available 기록 |
| EC2 | 이번 실습에서 신규 생성하지 않음 |
| 인터넷 연결 | 별도 구성·검증 필요 |
| S3 테스트 버킷 | 삭제 기록 |
| VPC/Subnet | 다음 수업을 위해 유지 |
| 장기 비용 | 현재 청구 내역 확인하지 않음 |

VPC와 Subnet 자체에는 일반적으로 별도의 기본 사용 요금이 없지만 연결된 NAT Gateway, Load Balancer, 공인 IPv4, EC2, EBS, 데이터 전송, VPC Endpoint 등의 요금은 별개다. 실습 종료 후 비용이 나가는 자원이 남아 있는지 확인하고 승인된 범위에서만 정리한다. 연결된 자원이 있는 VPC를 삭제할 때에는 의존성 순서와 소유권 확인이 필요하다.

## 22. 실습 결과 및 정리

| 실습 | 수업 원본에서 확인한 결과 |
| --- | --- |
| 그룹 변수 | 그룹별 파일 존재 확인 |
| nginx 초기 설치 | Rocky ok3 changed2 / Ubuntu ok4 changed1, 각각 failed0 |
| 웹 루트 | 배포판별 기본 경로 차이 확인 |
| 권한 문제 | sudo echo 리다이렉션 실패, sudo tee 활용 |
| include_tasks | 각 호스트 skipped1, 이후 선택 방식 skipped0 |
| HAProxy | stste 오타 수정 후 failed0/skipped0 |
| LB 접속 | compute3 페이지 응답, backend 3개 UP |
| 제거 작업 | LB에서 nginx 미설치 오류, HAProxy 그룹 별도 제거 성공 |
| AWS 인증 및 S3 | 호출자 확인, 버킷 생성·조회·삭제 |
| AWS VPC/Subnet | SDK 및 register 오류 수정 후 Available 확인 |

동적 include의 성능 개선 수치, 전체 HTTP 요청의 균등 분산, 장애 주입 시 자동 제외 및 복구, HAProxy 고가용성, 클라우드 자원의 현재 상태는 확인하지 않았다. 원본 첨부자료 전체를 대조하거나 수업 환경을 다시 실행한 것도 아니다. 신규 예제의 구문 검증, 원격 적용, 서비스 상태, 실제 사용자 응답은 각각 다른 검증 단계다.

오늘의 핵심은 값·대상·구성·실행 환경을 분리하는 것이다. 같은 Playbook을 여러 환경에서 사용하려면 변수의 최종값, 실제 OS, 접속 주소, 렌더링 결과, 인증 주체를 확인해야 한다. HAProxy 구성으로 서버 간 연결을 자동화했고 AWS 실습에서는 앞 작업의 결과를 다음 자원 생성에 전달하는 의존 관계까지 다뤘다.

## 참고 자료

- [Ansible - Using variables](https://docs.ansible.com/projects/ansible/latest/user_guide/playbooks_variables.html)
- [Ansible - Inventory](https://docs.ansible.com/projects/ansible/latest/inventory_guide/intro_inventory.html)
- [Ansible - Facts and magic variables](https://docs.ansible.com/projects/ansible/latest/user_guide/playbooks_vars_facts.html)
- [Ansible - get_url](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/get_url_module.html)
- [Ansible - include_tasks](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/include_tasks_module.html)
- [Ansible - template](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/template_module.html)
- [HAProxy - Backends](https://www.haproxy.com/documentation/haproxy-configuration-tutorials/proxying-essentials/configuration-basics/backends/)
- [HAProxy - Health checks](https://www.haproxy.com/documentation/haproxy-configuration-tutorials/reliability/health-checks/)
- [AWS CLI - IAM Identity Center authentication](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sso.html)
- [Ansible - amazon.aws.aws_caller_info](https://docs.ansible.com/projects/ansible/latest/collections/amazon/aws/aws_caller_info_module.html)
- [Ansible - amazon.aws.ec2_vpc_net](https://docs.ansible.com/projects/ansible/latest/collections/amazon/aws/ec2_vpc_net_module.html)
- [Ansible - amazon.aws.ec2_vpc_subnet](https://docs.ansible.com/projects/ansible/latest/collections/amazon/aws/ec2_vpc_subnet_module.html)
- [AWS - VPC route table examples](https://docs.aws.amazon.com/vpc/latest/userguide/route-table-options.html)
