---
title: "06.02 - Ansible 구성관리, Git 배포와 Handler·Facts"
date: 2026-12-04
draft: false
record_period: "학습일 2026.06.02"
description: "Terraform과 Ansible의 역할, 파일 관리 모듈, Git 기반 웹 배포, Handler와 설정 검증, Rocky·Ubuntu 조건 분기 및 CI/CD 개념."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 4주차"]
record_type: "daily"
study_date: "2026-06-02"
tags: ["KT Cloud Bootcamp", "Ansible", "IaC", "Git", "CI/CD", "Linux", "Apache", "YAML", "Automation"]
---

어제는 관리 노드에서 두 compute 서버로 SSH 접속하고 Ansible의 첫 Playbook을 실행했다. 오늘은 패키지와 서비스를 관리하는 것에서 시작해 파일 내용 변경, Git 저장소 배포, 설정 변경에 따른 서비스 재시작으로 자동화 범위를 넓혔다. 후반에는 Ubuntu 서버 두 대를 추가해 서로 다른 Linux 배포판을 같은 Playbook으로 관리했다.

당시 실습 기록과 이후 복습을 위해 보완한 코드 예시는 구분한다. 실습 IP, 개인 저장소 주소, 인증 정보는 공개용으로 변경하거나 제외했다. 기술 용어의 한국어 발음은 근사 표기다.

[부트캠프 4주차 학습기록](../kt-cloud-bootcamp-week-04/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. 관리망과 서비스망

![관리 노드에서 서버를 제어하는 경로와 사용자가 접속하는 경로](../../images/kt-cloud-bootcamp-20260602/network-paths.svg)

전날 구성한 OVS(Open vSwitch, 오픈브이스위치) 환경에서는 관리망과 외부 서비스 접근 경로를 구분했다. 관리 노드는 storage 역할을 겸하는 mgmt 서버였으며, 초기 대상은 Rocky Linux compute1·compute2였다. 뒤쪽 네트워크는 관리·마이그레이션·내부 통신 등의 용도로 이해했다. 이 구성이 곧 완전히 격리된 보안 영역을 입증하는 것은 아니다.

| 경로 | 공개용 예시 | 목적 |
| --- | --- | --- |
| 관리망 | 10.20.1.0/24 | SSH·Ansible 모듈 실행 |
| 서비스망 | 10.20.8.0/24 | 사용자의 HTTP 접근 |
| 초기 서버 | compute1·compute2 | Rocky 기반 웹서버 |
| 후반 추가 | compute3·compute4 | Ubuntu 기반 서버 |

관리망에서 SSH가 가능하다고 서비스망에서 HTTP가 가능한 것은 아니다. 네트워크 경로, 접근 정책, 리스닝 소켓, 서비스 응답은 각각 확인한다. SSH는 Secure Shell(시큐어 셸)로 암호화된 원격 접속 프로토콜이다.

## 2. IaC와 도구의 역할

![인프라 프로비저닝과 서버 구성관리](../../images/kt-cloud-bootcamp-20260602/iac-layers.svg)

IaC(Infrastructure as Code, 아이에이씨)는 인프라의 정의와 변경 과정을 코드로 관리하는 접근이다. Provisioning(프로비저닝)은 네트워크·서버·스토리지 등의 자원을 준비하는 과정이고, Configuration Management(컨피규레이션 매니지먼트, 구성관리)는 시스템 내부 상태를 관리하는 작업이다.

| 구분 | Terraform | Ansible |
| --- | --- | --- |
| 주된 사용 | 클라우드 자원 수명주기 | 서버 구성·배포·운영 작업 |
| 입력 | 구성 파일, 변수, Provider | Inventory, Playbook, 변수 |
| 상태 | State와 실제 자원 정보를 비교 | 모듈이 대상 상태를 조회·변경 |
| 실행 | plan, apply 등 | 작업 순서에 따라 모듈 실행 |
| 반복 | 구성·상태·외부 변화에 따라 계획 | 모듈과 작업 설계에 따라 멱등성 |

Terraform(테라폼)은 Provider(프로바이더)를 통해 자원 API와 통신한다. State(스테이트)는 구성의 자원 주소와 실제 자원 객체 사이의 대응 및 관련 정보를 보관한다. Dependency Graph(디펜던시 그래프)는 자원 간 의존 관계를 계산하는 구조다. 단순히 파일의 위에서 아래로 자원을 만드는 것이 아니다.

Terraform 구성에서 자원 블록을 제거하면 해당 관리 자원의 제거가 계획될 수 있다. 실제 삭제 여부는 State, lifecycle 설정, 이동·제거 선언, Provider의 동작과 변경 계획에 따라 판단한다. 파일을 지우는 행위가 그 즉시 클라우드 자원을 삭제하는 것은 아니다.

Ansible(앤서블)도 선언적인 모듈을 제공하고 클라우드 자원을 프로비저닝할 수 있다. Terraform과 Ansible의 경계를 절대적으로 구분하지 않는다. 예를 들어 Terraform이 VM과 네트워크를 만들고 Ansible이 OS 패키지·웹서버를 준비하는 조합이 가능하다. CloudFormation과 OpenStack Heat 역시 각 플랫폼의 자원 관리 도구로 설명되었다. 이날 Terraform apply나 실제 Jenkins Pipeline 구축을 완료한 기록은 아니다.

## 3. Ansible 구성요소와 문서 확인

| 요소 | 의미 | 예시 |
| --- | --- | --- |
| Control Node | Ansible 실행 위치 | mgmt |
| Inventory | 관리 대상과 그룹·접속 정보 | inventory.ini |
| Module | 작업 수행 기능 | ansible.builtin.dnf |
| Playbook | 대상·권한·작업 정의 | first.yml |
| Collection | 모듈·플러그인·역할 등의 배포 단위 | amazon.aws |

FQCN(Fully Qualified Collection Name, 에프큐씨엔)은 모듈의 소속을 포함한 완전한 이름이다. dnf와 ansible.builtin.dnf는 해당 환경에서 같은 모듈을 가리킬 수 있지만 이름 충돌을 피하기 위해 전체 이름을 사용하는 것이 명확하다. ansible.builtin은 ansible-core에 포함된 내장 콘텐츠이며 별도 Galaxy 컬렉션과 설치 방식이 다르다.

```bash {class="copy-code"}
ansible --version
ansible-galaxy collection list
ansible-doc ansible.builtin.lineinfile
ansible-doc ansible.builtin.git
```

공식 문서의 Parameters, Examples, Notes, Attributes를 확인한다. 특히 지원 버전, check mode, diff mode, 필요한 Python 라이브러리, 반환값을 검토한다. 수업에서 사용한 버전의 모듈과 최신 문서가 일치한다고 가정하지 않는다.

## 4. Inventory와 실행 계정 문제

![SSH 접속 사용자와 become 권한 상승](../../images/kt-cloud-bootcamp-20260602/ssh-become.svg)

원본에서는 root로 Playbook을 실행했을 때 대상 서버에 root로 접속하려다 Permission denied가 발생했다. 일반 실습 사용자로 다시 실행하여 SSH 접속 및 권한 상승을 수행했다. 이는 YAML 문법과 별개의 연결 오류다.

```text
Permission denied (publickey,gssapi-keyex,gssapi-with-mic,password)
unreachable=1
```

아래 Inventory는 주소와 계정을 바꾼 예시다. 문서용 IP는 실제 서버 주소로 교체해야 한다.

```ini
[rocky]
compute1 ansible_host=192.0.2.11
compute2 ansible_host=192.0.2.12

[rocky:vars]
ansible_user=labadmin
```

```bash
ansible-inventory -i inventory.ini --graph
ansible -i inventory.ini rocky --list-hosts
ansible -i inventory.ini rocky -m ansible.builtin.ping
ansible -i inventory.ini rocky -m ansible.builtin.command \
    -a 'id -un' -b -K
```

실제 sudo 정책이 암호 입력을 요구하는 경우 -K를 사용한다. 로컬 실행 계정과 원격 접속 계정, become 후 작업 계정은 서로 다를 수 있다. 원격 로그인 사용자를 명시해도 필요한 SSH 키·known_hosts·권한 설정이 맞아야 한다. 무제한 sudo나 호스트 키 검증 비활성화를 일반적인 해결책으로 사용하지 않는다.

## 5. 패키지·서비스·웹 파일 관리

![웹서버 구성 작업의 순서](../../images/kt-cloud-bootcamp-20260602/web-playbook.svg)

수업에서는 first.yml에 httpd, vim, git 설치를 작성하고 service, copy 모듈을 추가했다. 아래는 Rocky 전용 그룹과 안전한 자체 HTML을 사용하는 재구성 예시다. 실제 웹서버 교체가 필요한 경우 승인된 실습 서버에서만 실행한다.

```yaml
---
- name: Configure Rocky web servers
  hosts: rocky
  become: true
  gather_facts: false
  tasks:
    - name: Ensure required packages
      ansible.builtin.dnf:
        name:
          - httpd
          - vim
          - git
        state: present

    - name: Start Apache
      ansible.builtin.service:
        name: httpd
        state: started
        enabled: true

    - name: Deploy lab page
      ansible.builtin.copy:
        content: |
          <!doctype html>
          <title>Lab page</title>
          <h2>ANSIBLE LAB</h2>
        dest: /var/www/html/index.html
        owner: root
        group: root
        mode: '0644'
        backup: true
```

gather_facts: false는 자동 시스템 정보 수집을 생략한다. 대상 OS가 이미 고정되고 해당 정보가 필요 없는 경우 유용할 수 있다. 모듈 자체가 실행 중 필요한 정보를 조회할 수도 있으므로 모든 원격 정보 수집이 사라진다는 의미는 아니다.

원본에서는 curl로 외부 웹페이지 HTML을 내려받아 배포했다. 실제 웹서비스를 복제한 것이 아니고 외부 페이지의 HTML을 저장한 실습이다. 외부 리소스, JavaScript, 쿠키, API, 저작권과 사용 조건이 별도로 적용된다. 공개 재현 예제는 직접 작성한 HTML을 사용한다.

```bash
ansible-playbook -i inventory.ini first.yml --syntax-check
ansible-playbook -i inventory.ini first.yml --list-hosts
ansible-playbook -i inventory.ini first.yml --check --diff
```

--diff는 변경 내용에 비밀정보가 포함될 수 있으므로 필요할 때만 사용한다. --check는 지원하는 모듈의 예상 변경을 확인하는 기능이지 실제 적용 이후 HTTP 응답을 보장하지 않는다.

## 6. 실제 재실행 결과와 멱등성

![최초 변경과 재실행 시 변경 없음](../../images/kt-cloud-bootcamp-20260602/idempotent-runs.svg)

Idempotency(아이덤포턴시, 멱등성)는 같은 목표 상태와 조건에서 반복 적용해도 불필요한 변경을 추가로 발생시키지 않는 성질이다. 원본에는 다음 두 단계의 실행 요약이 기록되어 있다.

| 실행 | compute1·2 각각 | 해석 |
| --- | --- | --- |
| 패키지·서비스·copy | ok=3 changed=3 | 세 작업 변경 보고 |
| firewalld 작업 포함 재실행 | ok=4 changed=0 | 네 작업 성공, 추가 변경 보고 없음 |
| 파일 모듈 확장 | ok=9 changed=5 | 새 작업과 명령 실행으로 변경 보고 |

세 경우 모두 원본에는 unreachable=0, failed=0이 기록됐다. 두 번째 결과는 그때의 서버 상태에 대해 해당 네 작업이 이미 만족되었음을 보여준다. 이후 추가한 모든 작업이나 모든 모듈이 멱등성을 가진다는 증거는 아니다.

changed는 모듈이 변경을 보고한 횟수이며, 실제로 수정된 파일 수나 서비스 수와 동일하지 않다. 명령형 모듈은 상태 변화 없이 명령을 실행한 것만으로 changed를 보고할 수 있다.

원본은 교육 편의상 firewalld 중지와 SELinux enforcement 해제를 사용했다. 운영에서는 방화벽을 유지하고 필요한 HTTP 포트와 출발지 범위만 허용하며, SELinux 정책과 파일 컨텍스트를 적용한다. 해당 보안 설정 해제 명령은 재현 예제에서 제외했다.

## 7. 파일 관리 모듈의 선택

![파일 전체, 단일 줄, 관리 블록의 차이](../../images/kt-cloud-bootcamp-20260602/file-modules.svg)

| 모듈 | 관리 대상 | 주의점 |
| --- | --- | --- |
| file | 존재·종류·권한·소유자·시간 | touch 기본 동작은 시간 갱신 |
| copy | 파일 내용 또는 제어 노드 파일 | 전체 파일 교체 가능 |
| template | 변수 적용 파일 | Jinja2 렌더링, 변경 diff 검토 |
| lineinfile | 특정 한 줄 | regexp, 중복 및 위치 고려 |
| blockinfile | 마커로 구분한 블록 | 마커 충돌과 위치 고려 |

> [!WARNING]
> 원본에서는 a.txt를 state: touch로 생성하고 모든 사용자에게 읽기·쓰기·실행 권한을 부여했다. 일반 웹 파일에 모두 쓰기 권한을 주는 것은 위험하다. mode는 문자열로 인용하고 최소 권한으로 설정한다.

```yaml
- name: Ensure lab text exists
  ansible.builtin.file:
    path: /var/www/html/a.txt
    state: touch
    owner: root
    group: root
    mode: '0644'
    access_time: preserve
    modification_time: preserve
```

state: file은 기존 파일 속성을 관리하지만 없는 파일을 생성하지 않는다. state: touch는 기본값으로 접근·수정 시간을 갱신하므로 반복 실행에서 changed가 발생할 수 있다. preserve 설정은 기존 시간값을 유지하도록 하여 해당 작업의 불필요한 변경을 줄이는 보완이다. 파일이 처음 생성될 때는 당연히 변경이 발생한다.

## 8. lineinfile과 반복 처리

원본에서는 first line을 추가하고 with_items로 second line, third line, forth line을 반복 삽입했다. forth는 원본의 실제 문자열이며 fourth가 순서상 올바른 영어 표현이다.

```yaml
- name: Ensure required lines
  ansible.builtin.lineinfile:
    path: /var/www/html/a.txt
    line: "{{ item }}"
    state: present
  loop:
    - first line
    - second line
    - third line
    - fourth line
```

Jinja2(진자투)는 템플릿 표현식을 처리하는 엔진이다. item은 loop의 현재 항목을 담는 기본 변수다. 수업에서 사용한 with_items도 반복을 제공하지만 loop로 표현할 수 있다. 중첩 리스트 평탄화 등의 세부 의미가 항상 같은 것은 아니다.

regexp 없이 동일한 line을 추가하면 동일한 줄의 불필요한 재추가를 줄일 수 있다. 다만 이미 존재하는 중복 줄을 전부 제거하거나 파일의 전체 순서를 보장하는 동작은 아니다. 파일을 완전히 소유하는 경우에는 copy 또는 template로 전체 내용을 정의하는 편이 적절하다.

## 9. blockinfile과 YAML 문자열

![YAML literal과 folded 문자열 비교](../../images/kt-cloud-bootcamp-20260602/yaml-scalars.svg)

```yaml
- name: Manage lab block
  ansible.builtin.blockinfile:
    path: /var/www/html/a.txt
    marker: "# {mark} LAB EXAMPLE"
    block: |
      [block in file]
      - 5th line
      - 6th line
      - 7th line
```

기본 마커는 BEGIN ANSIBLE MANAGED BLOCK과 END ANSIBLE MANAGED BLOCK이다. 여러 blockinfile 작업으로 같은 파일의 서로 다른 블록을 관리한다면 각 블록을 식별할 수 있는 마커가 필요하다. {mark}를 보존해야 시작과 끝을 구분한다.

| YAML 표기 | 의미 |
| --- | --- |
| &#124; (literal) | 일반적으로 개행 유지 |
| > (folded) | 일반적인 연속 행의 개행을 공백으로 접음 |
| &#124;- | literal, 마지막 개행 제거 |
| >- | folded, 마지막 개행 제거 |
| &#124;+ 또는 >+ | 후행 개행 보존 |

위 표의 첫 열에 들어간 세로 막대는 YAML 문자 자체를 뜻한다. 실제 YAML에서 빈 줄, 추가 들여쓰기 및 chomping indicator에 따라 개행 결과가 달라진다.

```yaml
literal: |-
  alpha
  beta
folded: >-
  alpha
  beta
```

literal의 실제 문자열은 alpha와 beta 사이에 개행이 있고 folded는 공백이 있다. 설정 블록처럼 행 구조가 중요한 경우 literal을 사용한다.

원본에서 두 compute에 a.txt를 조회해 다음과 같은 내용이 확인됐다. 이때는 수업에서 사용한 기본 마커와 철자를 유지한다.

```text
first line
second line
third line
forth line
# BEGIN ANSIBLE MANAGED BLOCK
[block in file]
- 5th line
- 6th line
- 7th line
# END ANSIBLE MANAGED BLOCK
```

## 10. command와 shell의 변경 상태

| 구분 | command | shell |
| --- | --- | --- |
| 실행 방식 | 셸을 거치지 않고 명령 실행 | 원격 셸로 문자열 실행 |
| 파이프·리다이렉션 | 셸 기능 미사용 | 가능 |
| 권장 용도 | 단순 실행 및 조회 | 셸 기능이 실제 필요할 때 |
| 변경 판단 | 명시적인 조건 필요할 수 있음 | 명시적인 조건 필요할 수 있음 |

원본에서 cat으로 파일 내용을 읽은 결과에도 CHANGED가 표시되었다. 읽기 작업에 changed_when: false를 사용하는 것은 조회의 의미를 명확히 보고하는 보완이다.

```yaml
- name: Inspect lab text
  ansible.builtin.command:
    argv:
      - cat
      - /var/www/html/a.txt
  register: lab_text
  changed_when: false

- name: Confirm required content
  ansible.builtin.assert:
    that:
      - "'first line' in lab_text.stdout_lines"
      - "'[block in file]' in lab_text.stdout_lines"
```

register(레지스터)는 작업 결과를 변수에 저장한다. changed_when은 변경 여부를 판단하는 조건이고 failed_when은 실패 판단 조건이다. 반환 코드와 출력의 의미를 알고 사용할 때만 사용자 정의한다. 변경 표시를 숨겼다고 실제 부작용이 사라지거나 멱등성이 구현되는 것은 아니다. 명령 실패를 무조건 무시하는 패턴도 피한다.

## 11. Git으로 웹페이지 배포

![원격 Git 변경과 웹서버 배포 흐름](../../images/kt-cloud-bootcamp-20260602/git-deploy.svg)

Git(깃)은 분산 버전 관리 시스템이며 GitHub(깃허브)는 Git 저장소 호스팅과 협업 서비스다. clone은 저장소를 복제하는 과정이고 checkout은 선택한 리비전의 파일을 작업 디렉터리에 준비하는 과정이다.

원본에서 compute 서버의 /var/www/html/shop에 Git 저장소를 배포했다. 첫 웹 확인에서는 SHOP PAGE : VERSION2가, 원격 변경 후 Playbook을 다시 실행했을 때는 SHOP PAGE : VERSION0602가 표시됐다. git task는 두 compute에서 changed였고 당시 전체 recap은 각각 ok=10 changed=4 unreachable=0 failed=0이었다.

이날 사람이 Playbook을 실행한 것이며 GitHub push가 자동으로 배포를 시작하는 Pipeline까지 구성한 것은 아니다.

```yaml
- name: Check out approved shop revision
  ansible.builtin.git:
    repo: "{{ shop_repo }}"
    dest: /srv/lab-shop/source
    version: "{{ shop_revision }}"
    update: true
    force: false
```

shop_repo와 shop_revision은 사전에 승인된 실제 저장소 URL 및 커밋 SHA로 정의한다. 위 작업은 해당 경로의 접근 권한 및 Git 인증, 호스트 키 검증, 디렉터리 준비가 선행된 경우에 실행한다.

| 옵션 | 해석 |
| --- | --- |
| repo | 원격 Git 저장소 |
| dest | 대상 서버의 작업 경로 |
| version | 브랜치·태그·커밋 등의 리비전 |
| update | 저장소 변경을 확인하고 반영 |
| force | 로컬 변경 강제 폐기 여부 |

update: true는 무조건 최신 브랜치 HEAD를 서비스에 적용한다는 뜻이 아니다. version 설정에 따라 특정 리비전을 유지할 수 있다. 운영 배포는 승인된 커밋 또는 검증된 Artifact를 지정하여 재현성과 롤백 기준을 확보하는 것이 좋다.

> [!WARNING]
> 원본에서는 저장소 전체를 웹 루트에 clone했다. 이 경우 .git 디렉터리나 비공개 설정이 외부에 노출될 위험이 있다. 새 운영 예시는 소스를 웹 루트 바깥에 checkout하고 공개 대상 파일만 선별하여 배포한다.

## 12. Git 변경에서 실제 서비스 배포까지

![소스 검사와 이미지 빌드, Registry, 배포 및 검증](../../images/kt-cloud-bootcamp-20260602/cicd-pipeline.svg)

CI(Continuous Integration, 지속적 통합)는 코드 변경을 자주 통합하고 자동 검사·빌드 등으로 상태를 확인하는 방식이다. CD는 Continuous Delivery(지속적 제공) 또는 Continuous Deployment(지속적 배포)로 쓰인다. 전자는 릴리스 가능한 상태를 지속적으로 유지하며 승인 후 배포할 수 있고, 후자는 검증된 변경을 자동 배포하는 형태다.

| 도구 | 역할 |
| --- | --- |
| Git/GitHub | 소스 변경 이력과 협업 |
| Jenkins | Pipeline 실행 및 자동화 조율 |
| SonarQube | 정적 분석 및 품질·보안 관련 지표 |
| Docker | 애플리케이션과 실행 환경을 이미지로 패키징 |
| Registry | 이미지 저장·배포 |
| AWS | 서비스가 운영될 수 있는 인프라 |
| Ansible | 배포 대상 구성·설정 변경·운영 자동화 |

Registry(레지스트리)는 컨테이너 이미지 등의 Artifact를 저장하고 제공하는 서비스다. Artifact(아티팩트)는 빌드 과정에서 만들어진 배포 가능한 산출물이다. SonarQube 분석만으로 보안 취약점이 없다고 보장할 수 없으며 테스트·의존성 검사·이미지 검사 등도 필요하다.

수업에서 배운 흐름을 운영 관점으로 보완하면 다음과 같다.

1. 코드 변경과 리뷰를 거친다.
2. 동일 소스에서 테스트·빌드와 검사 결과를 남긴다.
3. 빌드된 이미지를 불변 리비전이나 Digest로 추적한다.
4. 승인된 환경으로 배포하고 HTTP·서비스 상태를 확인한다.
5. 실패하면 이전 검증된 산출물로 복구할 수 있도록 준비한다.

Docker 컨테이너가 같은 이미지로 실행된다고 해서 외부 환경 변수, 볼륨, 네트워크, CPU 아키텍처, 호스트 커널 등의 차이가 없어지는 것은 아니다.

## 13. Apache Listen 설정과 정규표현식

![정규표현식으로 활성 Listen 포트 행 선택](../../images/kt-cloud-bootcamp-20260602/listen-regex.svg)

Apache httpd(아파치 에이치티티피디)는 HTTP 웹서버다. Listen 지시문은 서버가 어떤 주소·포트에서 연결을 수신할지를 정의한다. 수업에서는 80번에서 8888번으로 변경했다.

원본 패턴은 ^Listen\s+[0-9]+였다. Python 정규표현식에서 ^는 시작, \s+는 하나 이상의 공백 문자, [0-9]+는 숫자 한 개 이상을 뜻한다. 원본 패턴은 단순 포트 설정을 찾을 수 있지만 줄 끝이 고정되지 않았고 들여쓰기·주소 지정 형태·복수 Listen 설정을 충분히 고려하지 않는다.

| 줄 | 원본 패턴 | 좁힌 예시 패턴 |
| --- | --- | --- |
| Listen 80 | 일치 | 일치 |
| Listen 8888 | 일치 | 일치 |
| Listen 8080 | 일치 | 불일치 |
| #Listen 80 | 불일치 | 불일치 |
| Listen 192.0.2.10:80 | 일부 접두부 일치 가능 | 불일치 |
| 공백으로 들여쓴 Listen 80 | 불일치 | 일치 |

좁힌 예시는 ^[ \t]*Listen[ \t]+(?:80|8888)[ \t]*$ 이다. 원래 줄과 목표 줄 모두 일치하게 하여 동일 변경 재적용 시 중복 추가 가능성을 줄인다. 이 패턴도 Listen 지시문이 여러 개 있거나 다른 파일에서 포함되는 구성을 전부 관리하지는 않는다.

```bash
grep -nE '^[[:space:]]*Listen[[:space:]]+' /etc/httpd/conf/httpd.conf
httpd -t
```

grep -E는 POSIX 확장 정규표현식을 사용하며 Ansible regexp의 Python 정규표현식과 문법이 완전히 같지 않다. 위 조회는 다른 Include 파일의 Listen까지 확인하는 검사는 아니다. 실제 구성 파일 전체와 include 관계를 확인한다.

원본은 gawk, /etc/passwd 필드 분리 및 정규표현식의 문자 클래스·수량자·선택·그룹을 연습했다.

```bash
printf '%s\n' 'labuser:x:1001:1001:Lab User:/home/labuser:/bin/bash' |
    awk -F: '{print $1, $3, $7}'
```

실제 계정 데이터 대신 가상의 행을 사용한다. [abc]는 문자 집합, {2,4}는 반복 수량, |는 대안, ()는 그룹화다. 사용하는 정규표현식 엔진에 따라 지원 문법이 다르다.

## 14. validate: 적용 전에 파일 검사

![후보 파일 생성, 검증 성공 시 반영, 실패 시 기존 파일 유지](../../images/kt-cloud-bootcamp-20260602/validate-flow.svg)

원본에서는 lineinfile의 validate를 사용해 임시 파일에 Listen 8888 문구가 들어 있는지를 grep으로 검사했다. %s는 Ansible이 준비한 임시 파일의 경로로 치환된다.

```yaml
validate: "grep 'Listen 8888' %s"
```

이는 당일 실습에 쓰인 문자열 확인 방식이다. 주석이나 잘못된 다른 문맥의 문자열이 있어도 통과할 수 있으며 Apache 문법 전체를 검증하지 않는다. validate는 일반적으로 셸 확장과 파이프를 사용하는 명령 문자열이 아닌 검증 명령 인자 방식으로 실행된다.

다음은 단순한 단일 Listen 실습 파일을 전제로 한 보완 예시다. 후보 구성의 include 경로와 ServerRoot가 원래 서비스와 일치해야 하며 실제 배포판에서 검증 명령을 먼저 확인한다.

```yaml
- name: Change approved lab HTTP port
  ansible.builtin.lineinfile:
    path: /etc/httpd/conf/httpd.conf
    regexp: '^[ \t]*Listen[ \t]+(?:80|8888)[ \t]*$'
    line: 'Listen 8888'
    backup: true
    validate: '/usr/sbin/httpd -t -f %s'
  notify: Restart Apache
```

lineinfile은 regexp가 여러 줄에 일치하면 일반적인 state: present의 경우 마지막 일치 줄을 변경한다. 일치하지 않으면 새 줄을 추가할 수 있다. 운영에서는 의도한 기존 설정이 정확히 한 줄 존재하는지 사전 확인하고, 다중 리스너가 필요한 구성에서는 template와 전체 검증 등 다른 방법을 고려한다.

validate가 성공하더라도 8888 포트의 실제 바인딩, SELinux http_port_t 정책, 방화벽, 외부 연결까지 검증된 것은 아니다. backup: true 역시 자동 롤백을 의미하지 않는다. 복구에 사용할 파일과 서비스 재시작 절차를 별도로 관리한다.

## 15. Handler와 notify

![변경된 작업이 Handler를 예약하고 실행하는 흐름](../../images/kt-cloud-bootcamp-20260602/handler-flow.svg)

Handler(핸들러)는 일반 작업이 변경을 보고하고 notify로 통지할 때 실행하도록 정의한 후속 작업이다. 같은 Handler를 여러 작업이 통지해도 보통 해당 실행 시점에 호스트별로 한 번 실행되어 불필요한 재시작을 줄인다.

```yaml
handlers:
  - name: Restart Apache
    ansible.builtin.service:
      name: httpd
      state: restarted
```

handlers는 play 수준에서 tasks와 같은 깊이에 둔다. notify 이름은 대응하는 Handler 이름과 일치해야 한다. state: restarted는 실행될 때 서비스 재시작을 수행한다. started와 달리 이미 실행 중이라고 재시작을 생략하는 것이 아니다.

| 경우 | 예상 동작 |
| --- | --- |
| 설정 변경 | notify 발생, Handler 실행 대상 |
| 설정 동일 | 해당 task에서 notify 없음 |
| 여러 task가 같은 Handler 통지 | 한 실행 시점에 중복 실행 억제 |
| 변경 후 후속 task 실패 | 기본 동작에서 해당 호스트 Handler 미실행 가능 |
| meta: flush_handlers | 대기 Handler를 해당 시점에 실행 |

Handler는 보통 play 내 정해진 구간 이후 실행된다. 즉시 실행된다고 생각하면 재시작 이전에 HTTP 검사를 실행하는 오류가 발생할 수 있다. force_handlers는 후속 task 실패 시에도 통지된 Handler를 실행하도록 조정할 수 있으나 연결 불가 등으로 실행하지 못할 수 있다. 무조건 켜기보다는 실패 이후 설정 상태와 서비스 안전성을 고려한다.

## 16. 포트 변경 결과와 운영 검증

원본에는 두 compute에서 Listen 변경과 RUNNING HANDLER [restart httpd]가 각각 changed로 출력됐고, 전체 recap은 각각 ok=12 changed=4 unreachable=0 failed=0이었다. compute1의 서비스망 8888 포트에서 앞서 배포한 웹페이지가 나타난 기록도 있다.

![구성 검증과 실제 서비스 연결을 분리](../../images/kt-cloud-bootcamp-20260602/port-verification.svg)

```bash
httpd -t
systemctl is-active httpd
ss -lntp
curl --fail --show-error --max-time 5 http://127.0.0.1:8888/
```

실제 사용자 경로의 HTTP 응답도 별도로 확인해야 한다. 관리망에서만 접속하거나 loopback에서 확인한 결과는 서비스망의 접근 허용을 증명하지 못한다. 포트 변경 전 기존 연결의 영향, 포트 충돌, 방화벽 zone과 SELinux 정책을 검토한다.

> [!NOTE]
> 다음 작업에서 포트 변경이 없으면 Handler가 실행되지 않을 것으로 기대할 수 있지만, 원본에 그 재실행 결과가 별도로 남아 있지 않다. 앞서 ok=4 changed=0으로 확인된 일반 구성관리 재실행과 이 Handler 재실행 기대값을 혼동하지 않는다.

## 17. Rocky와 Ubuntu 혼합 환경

![두 종류의 Linux 배포판과 공통 관리 노드](../../images/kt-cloud-bootcamp-20260602/mixed-os.svg)

후반부에는 compute3·compute4에 Ubuntu 24.04를 추가했다. mgmt에서 네 compute 모두 Ansible ping pong과 become 후 whoami root 응답을 확인한 기록이 있다.

| 호스트 | 배포판 | 패키지 관리자 |
| --- | --- | --- |
| compute1 | Rocky 8.10 | dnf |
| compute2 | Rocky 8.10 | dnf |
| compute3 | Ubuntu 24.04 | apt |
| compute4 | Ubuntu 24.04 | apt |

원본의 설치 준비에는 SSH 서비스 활성화, 계정·공개키 등록, 방화벽·sudo·runlevel 조정이 있다. 운영에서는 기본 보안 정책을 무력화하지 않고 관리망에서의 필요한 접근만 허용한다. 기존 키를 불필요하게 복사하거나 노출하지 않는다. Ubuntu와 Rocky의 Python 및 모듈 의존성은 사용하는 Ansible 버전의 지원 범위를 확인한다.

```ini
[rocky]
compute1 ansible_host=192.0.2.11
compute2 ansible_host=192.0.2.12

[ubuntu]
compute3 ansible_host=192.0.2.13
compute4 ansible_host=192.0.2.14

[compute:children]
rocky
ubuntu

[compute:vars]
ansible_user=labadmin
```

## 18. Facts 수집과 debug

Facts(팩츠)는 대상 시스템에서 수집한 배포판·버전·네트워크·패키지 관리자 등의 정보다. gather_facts: true를 사용하면 일반적으로 setup 모듈을 통해 자동 수집한다.

```yaml
---
- name: Inspect Linux distributions
  hosts: compute
  gather_facts: true
  tasks:
    - name: Report selected facts
      ansible.builtin.debug:
        msg: >-
          Package manager: {{ ansible_facts['pkg_mgr'] }},
          OS: {{ ansible_facts['distribution'] }}
          {{ ansible_facts['distribution_version'] }}
```

원본에서는 ansible_pkg_mgr, ansible_distribution, ansible_distribution_version과 같은 최상위 변수로 조회했다. 보완 예시는 ansible_facts 딕셔너리를 직접 사용한다. 최상위 Fact 변수 주입 여부는 Ansible 설정과 버전에 영향을 받는다.

```bash
ansible -i inventory.ini compute -m ansible.builtin.setup \
    -a 'filter=ansible_distribution*'
```

Facts 전체를 공개 로그에 남기면 실제 주소·호스트명·장비 정보가 드러날 수 있다. 필요한 필드만 조회한다. 오래된 Facts 캐시를 사용하면 현재 서버의 실제 OS 및 구성과 다를 수 있다는 점도 고려한다.

## 19. when과 패키지 관리자 분기

![호스트별 Facts 평가와 설치 작업 분기](../../images/kt-cloud-bootcamp-20260602/facts-when.svg)

when(웬)은 각 호스트에 대해 작업 실행 여부를 결정하는 조건식이다. 원본에서는 action: "{{ ansible_pkg_mgr }} name=httpd state=latest" 형태로 동적 모듈을 선택하고 Rocky와 Ubuntu 조건을 나눴다.

새 예시에서는 각 모듈을 명시적으로 작성하고 state: present를 사용한다. 최신 버전 설치보다 이미 승인된 상태를 보장하려는 목적에 맞춘 것이다.

```yaml
---
- name: Install web package by OS
  hosts: compute
  gather_facts: true
  become: true
  tasks:
    - name: Check supported distribution
      ansible.builtin.assert:
        that:
          - ansible_facts['distribution'] in ['Rocky', 'Ubuntu']

    - name: Install Apache on Rocky
      ansible.builtin.dnf:
        name: httpd
        state: present
      when: ansible_facts['distribution'] == 'Rocky'

    - name: Install Nginx on Ubuntu
      ansible.builtin.apt:
        name: nginx
        state: present
      when: ansible_facts['distribution'] == 'Ubuntu'
```

이 Playbook은 패키지 존재를 확인하는 범위이며 서비스 시작·외부 접근 여부를 검증하지 않는다. apt 저장소 메타데이터 갱신 필요성 및 설치에 따른 자동 시작 여부는 배포판 정책을 확인한다. package 모듈을 이용하면 일반적인 패키지 관리자 차이를 추상화할 수 있지만 httpd와 nginx처럼 이름과 목표가 다르면 변수나 분기 설계가 필요하다.

원본의 3rd.yml에서 root 원격 인증 오류가 발생한 뒤 일반 사용자로 전환하여 재실행했다. 최종 Rocky 두 서버는 기존 httpd 상태를 만족했고 Ubuntu 두 서버는 nginx 설치 변경을 보고했다.

| 호스트 | Rocky 작업 | Ubuntu 작업 | 원본 recap |
| --- | --- | --- | --- |
| compute1 | ok | skipped | ok=2 changed=0 skipped=1 |
| compute2 | ok | skipped | ok=2 changed=0 skipped=1 |
| compute3 | skipped | changed | ok=2 changed=1 skipped=1 |
| compute4 | skipped | changed | ok=2 changed=1 skipped=1 |

모두 failed=0이라는 기록이 있다. gather_facts와 해당 OS의 패키지 작업이 ok에 포함되고 다른 OS 작업은 skipped로 표시된다. skipped는 조건이 거짓일 때 정상적으로 나타날 수 있다. 지원하지 않는 OS에서 모든 설치 작업이 건너뛰어지는 문제를 방지하기 위해 보완 예제에는 assert를 추가했다.

## 20. 결과 검증과 다음 학습

| 영역 | 원본에서 확인된 범위 |
| --- | --- |
| 첫 웹 구성 | 두 서버 ok=3 changed=3 |
| 기존 구성 재실행 | 두 서버 ok=4 changed=0 |
| 파일 관리 확장 | 두 서버 ok=9 changed=5, a.txt 내용 확인 |
| Git 배포 | VERSION2 → VERSION0602 웹 확인 |
| Handler | 양쪽 restart 변경 보고, compute1:8888 웹 확인 |
| 이기종 환경 | 네 서버 pong, become 후 root 응답, Facts 출력 |
| OS 분기 | Rocky ok·Ubuntu changed, 각 skipped=1 |
| 별도 확인 필요 | Handler 재실행, 전 노드 HTTP 응답, 운영 방화벽·SELinux 정책, 실제 전원 상태 |

새 예시의 syntax-check, check mode 및 실제 원격 적용은 각각 별개다. 원본의 관리자 권한·보안 정책 완화와 종료 명령은 현재 운영 지시가 아니다. 실습 중 마지막 서버 종료 과정도 기록되어 있으나 연결 단절과 실제 전원 상태를 구분한다.

다음 학습에서는 Inventory 변수, group_vars, vars_files, OS별 작업 분리, HAProxy 설정 템플릿 및 AWS 자원 자동화를 공부한다. 여러 서버에서 같은 명령을 실행하는 것을 넘어 대상의 상태와 환경 차이를 제어하고 배포를 검증하는 것이 이번 수업의 핵심이었다.

## 참고 자료

- [Ansible file module](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/file_module.html)
- [Ansible lineinfile module](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/lineinfile_module.html)
- [Ansible blockinfile module](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/blockinfile_module.html)
- [Ansible git module](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/git_module.html)
- [Ansible handlers](https://docs.ansible.com/projects/ansible/latest/user_guide/playbooks_handlers.html)
- [Ansible error handling](https://docs.ansible.com/projects/ansible/latest/playbook_guide/playbooks_error_handling.html)
- [Ansible conditionals](https://docs.ansible.com/projects/ansible/latest/playbooks_conditionals.html)
- [Ansible return values](https://docs.ansible.com/projects/ansible/latest/common_return_values.html)
- [Apache HTTP Server documentation](https://httpd.apache.org/docs/2.4/)
- [Terraform documentation](https://developer.hashicorp.com/terraform/docs)
