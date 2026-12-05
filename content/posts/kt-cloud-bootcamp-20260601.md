---
title: "06.01 - Bash 반복 자동화, OVS 경로 복구 및 Ansible 입문"
date: 2026-12-04
draft: false
record_period: "학습일 2026.06.01"
description: "Bash 조건과 반복, 사용자 관리 메뉴와 KVM VM 반복 생성, OVS 기본 경로 복구, Ansible Inventory·SSH·ad-hoc·Playbook 실습."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 4주차"]
record_type: "daily"
study_date: "2026-06-01"
tags: ["KT Cloud Bootcamp", "Linux", "Bash", "KVM", "Open vSwitch", "Ansible", "IaC", "SSH", "YAML"]
---

지난 금요일에는 Bash 조건문으로 가상 머신을 생성하고 cron으로 백업을 예약했다. 오늘은 같은 명령을 여러 대상에게 반복하는 구조를 공부하고, compute 노드에서 인터넷 경로가 사라진 문제를 해결한 뒤 Ansible로 원격 서버를 관리했다. 명령을 순서대로 실행하는 자동화와 원하는 상태를 유지하는 자동화의 차이가 중요했다.

원본의 실습 주소, 계정 비밀번호, 키 자료는 공개용 예시로 바꾸거나 제외했다. 실제 수업 결과와 추가로 작성한 안전한 예시를 구분한다. 기술 용어의 한국어 발음은 근사 표기다.

[부트캠프 4주차 학습기록](../kt-cloud-bootcamp-week-04/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. 수업의 전체 흐름

![Bash부터 Ansible Playbook으로 이어지는 자동화](../../images/kt-cloud-bootcamp-20260601/automation-roadmap.svg)

| 구간 | 학습 및 실습 |
| --- | --- |
| Bash 기본 | 변수, 인용, 명령 치환, 종료 코드 |
| 관리 메뉴 | 사용자 생성·삭제, ping 결과에 따른 분기 |
| 반복 작업 | for문, 목록·파일·명령 출력, VM 반복 생성 |
| 네트워크 | OVS vswitch01 IP와 기본 경로 복구 |
| Ansible | SSH 키, Inventory, 모듈, 그룹별 제어 |
| Playbook | YAML로 패키지 설치 작업 정의 |

Shell Script(셸 스크립트)는 셸 명령을 파일에 묶어 실행하는 방식이다. Ansible(앤서블)은 서버나 장비를 자동화하고 설정 상태를 관리하는 도구다. 두 도구 모두 반복 작업에 유용하지만, 여러 서버의 접속·대상 관리·실패 보고까지 직접 구현할지 기존 자동화 프레임워크를 사용할지에 차이가 있다.

## 2. Bash 변수와 확장

Bash(Bourne Again SHell, 배시)는 명령 해석기다. Shebang(시뱅)은 첫 줄의 #!로 실행할 인터프리터를 지정한다.

```bash
#!/bin/bash
name=compute
printf '%s\n' "$name"
printf '%s\n' "${name}-01"
printf '%s\n' '$name'
now=$(date +%Y%m%d)
count=$((1 + 2))
printf '%s %s\n' "$now" "$count"
```

| 표현 | 의미 |
| --- | --- |
| name=value | 대입, 등호 주변 공백 없음 |
| "$name" 또는 "${name}" | 변수 확장 |
| '문자열' | 확장하지 않고 문자 그대로 |
| $(command) | 명령 치환, 끝의 개행 제거 |
| $((expression)) | 정수 산술 확장 |
| $[1+2] | 과거 Bash 산술 문법, 새 코드에서는 비권장 |

IFS(Internal Field Separator, 아이에프에스)는 확장된 값을 단어로 나눌 때 사용하는 구분자다. 기본값은 공백·탭·개행이다. 따옴표 없는 변수 확장과 명령 치환 결과에는 단어 분리와 파일명 확장이 적용될 수 있다.

```bash
value='Seoul New York'
printf '<%s>\n' $value    # 분리 동작 설명용
printf '<%s>\n' "$value"  # 하나의 값
```

위 첫 줄은 의도적으로 인용하지 않은 교육 예시다. 운영 코드에서는 일반적으로 변수를 인용한다. read -r는 백슬래시를 문자 그대로 읽고, IFS=를 함께 쓰면 선행·후행 공백도 보존할 수 있다.

```bash
printf 'Enter a label: '
IFS= read -r label || exit 1
printf 'Label: <%s>\n' "$label"
```

## 3. 종료 상태와 조건식

![관리 메뉴의 입력 검증과 조건 분기](../../images/kt-cloud-bootcamp-20260601/condition-menu.svg)

Exit Status(엑시트 스테이터스, 종료 상태)는 명령이 호출자에게 돌려주는 숫자다. 0은 통상 성공이고, 0이 아니면 명령별 의미를 확인해야 한다. Bash if는 조건 위치의 명령이 성공했는지를 평가한다.

```bash
if test -d "$HOME"; then
    printf '%s\n' 'Home directory exists'
else
    printf '%s\n' 'Home directory missing' >&2
fi
```

| 형태 | 비교 대상 |
| --- | --- |
| [ "$n" -eq 1 ] | 숫자 |
| [ "$name" = "compute" ] | 문자열 |
| [ -z "$name" ] | 빈 문자열 |
| [ -f "$path" ] | 일반 파일 |
| [ -d "$path" ] | 디렉터리 |
| [ -r "$path" ] | 읽기 가능 여부 |
| [[ "$name" =~ ^[a-zA-Z0-9_-]+$ ]] | Bash 정규표현식 검사 |

[는 test와 같은 방식으로 인자를 해석하므로 공백이 필요하다. [[ ]]는 Bash의 조건 구문으로 내부 확장 결과에 일반적인 단어 분리와 글로빙이 적용되지 않는다. =~ 오른쪽 전체를 인용하면 정규식이 문자 그대로 해석될 수 있으므로 패턴과 사용자 데이터를 구분한다.

```bash
if [[ "$name" =~ ^[a-z][a-z0-9_-]{0,31}$ ]]; then
    printf 'Valid lab name: %s\n' "$name"
fi
```

&&는 앞 명령이 성공한 경우에, ||는 실패한 경우에 다음 명령을 실행한다. 두 조건은 단순한 명령 연결에도 사용한다. A && B || C는 B가 실패해도 C가 실행될 수 있어 항상 if/else와 같지 않다.

$?는 직전 명령의 종료 상태이므로 저장 전에 echo 등의 다른 명령을 실행하지 않는다. 파이프라인의 종료 상태는 기본적으로 마지막 명령에 의해 결정되며 Bash의 pipefail로 앞 단계 실패도 반영할 수 있다.

## 4. 사용자 관리 메뉴 실습

수업에서는 번호 1~4를 입력받아 사용자 생성, 사용자 삭제, ping 시험, 종료를 선택하는 프로그램 f1.sh를 작성했다.

| 메뉴 | 원본에서 학습한 명령 | 목적 |
| --- | --- | --- |
| 1 | useradd, chpasswd | 사용자 생성과 초기 인증 설정 |
| 2 | userdel -r | 사용자 및 홈 디렉터리 제거 |
| 3 | ping -c 3 | 네트워크 응답 확인 |
| 4 | exit | 메뉴 종료 |

원본에는 내가 작성한 코드와 강사님 예제를 비교한 내용이 있다. 초기 비밀번호 설정 방식과 grep, $? 사용법에 차이가 있었다. 실제 계정 생성·삭제 출력 전체가 남은 것이 아니라 기능별 시험 절차와 예시가 기록되어 있으므로 모든 테스트를 성공했다고 단정하지 않는다.

### 사용자 존재 확인

```bash
name=labuser01
getent passwd "$name"
id "$name"
```

getent(겟엔트)는 Name Service Switch에 따라 계정 등 시스템 데이터베이스를 조회한다. /etc/passwd를 grep으로 직접 검사하면 로컬 계정만 확인할 수 있어 LDAP 등의 외부 계정이 있는 환경에서는 불완전할 수 있다. getent의 반환 상태 역시 데이터베이스 접근 오류와 계정 부재를 구분해 해석한다.

useradd는 계정을 생성한다. chpasswd는 표준 입력을 통해 계정별 암호를 설정하며, 암호를 코드·명령 이력·로그에 기록하지 않도록 주의한다. 실습에서 사용한 공통 초기 비밀번호는 공개하지 않는다. 운영에서는 승인된 계정 수명주기와 SSH 키, 중앙 인증 정책을 사용한다.

> [!WARNING]
> userdel -r은 계정의 홈 디렉터리와 메일 스풀 등을 제거할 수 있다. 홈 외부 파일까지 자동 정리하는 것은 아니다. 시스템 계정·실제 운영 계정·서비스 계정에는 실습용 삭제 스크립트를 실행하지 않는다. 데이터 백업, 실행 중 프로세스, 파일 소유권 및 사용자 승인 확인이 선행되어야 한다.

### 부작용 없는 메뉴 구조 예시

아래 코드는 실제 계정을 생성하거나 삭제하지 않는 연습용이다. 입력 분기와 유효성 검사를 익힌다. 3번도 실제 네트워크 요청 대신 확인 메시지만 출력한다.

```bash
#!/bin/bash
printf '%s\n' '1. Plan account creation' \
    '2. Plan account removal' '3. Plan ping' '4. Exit'
printf 'Choice: '
IFS= read -r choice || exit 1

case "$choice" in
    1|2)
        printf 'Lab account name: '
        IFS= read -r name || exit 1
        [[ "$name" =~ ^labuser[0-9]{1,4}$ ]] || {
            printf 'Invalid lab account name\n' >&2
            exit 1
        }
        printf 'PLAN ONLY: option=%s account=%s\n' "$choice" "$name"
        ;;
    3)
        printf 'Target: '
        IFS= read -r target || exit 1
        [[ "$target" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]{0,252}$ ]] || {
            printf 'Invalid target\n' >&2
            exit 1
        }
        printf 'PLAN ONLY: ping target=%s\n' "$target"
        ;;
    4) exit 0 ;;
    *) printf 'Invalid choice\n' >&2; exit 1 ;;
esac
```

메뉴 구조 자체의 검증과 실제 시스템 변경의 검증은 구분한다. 실제 변경 단계에서는 권한, 대상 목록, 중복 여부와 명령별 반환 상태를 확인해야 한다.

### ping의 성공과 실패

```bash
if ping -c 3 -W 2 192.0.2.10; then
    printf 'ICMP reply received\n'
else
    printf 'ICMP check did not succeed\n' >&2
fi
```

192.0.2.10은 문서용 예시 주소다. 실제 시험에서는 허용된 대상 주소를 지정한다. ping의 종료 코드 0은 네트워크 응답을 의미할 수 있지만 세 패킷 모두 손실 없이 도달했다는 뜻은 아니다. ICMP를 차단하는 정상 서버도 있고 HTTP·SSH 상태와는 별개다. 오류 출력을 숨기기보다 진단 로그에 보존하는 편이 좋다.

## 5. for 반복문과 목록 처리

![목록과 배열, 행 단위 반복의 차이](../../images/kt-cloud-bootcamp-20260601/loop-inputs.svg)

for는 목록을 하나씩 꺼내 지정한 명령을 반복한다. 원본에서는 공백으로 분리된 문자열, 명령 출력, 파일 및 C 스타일 for를 비교했다.

```bash
for city in Seoul Busan "New York"; do
    printf 'City: %s\n' "$city"
done
```

공백을 포함한 값을 하나의 항목으로 보존하려면 배열을 사용하기 좋다.

```bash
cities=(Seoul Busan "New York")
for city in "${cities[@]}"; do
    printf '<%s>\n' "$city"
done
```

단순 for item in $(cat file)은 단어 분리와 글로빙 때문에 파일의 행을 그대로 보존하지 못한다. 행 단위 입력이 필요하면 아래처럼 읽는다. hosts.txt는 자신이 만든 실습 파일을 사용한다.

```bash
while IFS= read -r line || [[ -n "$line" ]]; do
    printf '%s\n' "$line"
done < hosts.txt
```

마지막 개행이 없는 파일도 처리한다. 빈 행이나 주석은 실제 파일 형식에 맞게 추가 검사할 수 있다. awk는 필드 선택에 유용하지만 구분자와 필드 개수가 보장되는 데이터에서 사용한다.

```bash
printf '%s\n' 'compute1 192.0.2.11' 'compute2 192.0.2.12' |
    awk '{print $2}'
```

숫자를 증가시키는 경우 C 스타일 for가 편리하다.

```bash
for ((i=1; i<=3; i++)); do
    printf 'testvm-%d\n' "$i"
done
```

첫 번째 식은 초기화, 두 번째는 계속 조건, 세 번째는 증감식이다. 산술 문법에 검증하지 않은 사용자 입력을 그대로 넣지 않는다.

## 6. KVM VM 이름 자동 생성

![입력 수량에 따라 VM 이름과 디스크 이름 생성](../../images/kt-cloud-bootcamp-20260601/vm-name-plan.svg)

KVM(Kernel-based Virtual Machine, 케이브이엠)은 Linux의 가상화 기능이다. libvirt(리브버트)는 가상 머신을 관리하는 API와 도구를 제공한다. 수업의 과제는 VM 기본 이름과 수량을 입력받아 1개일 때는 기본 이름, 2~5개일 때는 뒤에 번호를 붙여 만드는 것이었다.

| 입력 | 생성 대상 |
| --- | --- |
| labvm, 1 | labvm |
| labvm, 3 | labvm-1, labvm-2, labvm-3 |
| 수량 0·6·문자 | 오류 처리 |

같은 libvirt 연결의 도메인 이름은 고유해야 한다. AWS EC2의 Name 태그는 중복될 수 있으며 실제 자원 식별자는 Instance ID다. 여러 compute가 같은 스토리지에 VM 디스크를 생성할 때에는 호스트별 이름이 고유하다는 것만으로 파일 충돌을 방지할 수 없다.

아래는 실제 가상 머신을 만들지 않고 생성 계획만 출력하는 새 예시다.

```bash
#!/bin/bash
set -u

IFS= read -r base || exit 1
IFS= read -r count || exit 1
[[ "$base" =~ ^[a-zA-Z][a-zA-Z0-9_-]{0,39}$ ]] || {
    printf 'Invalid base name\n' >&2
    exit 1
}
case "$count" in
    1|2|3|4|5) ;;
    *) printf 'Count must be 1 to 5\n' >&2; exit 1 ;;
esac

for ((i=1; i<=count; i++)); do
    name="$base"
    if ((count > 1)); then
        name="${base}-${i}"
    fi
    printf 'VM=%s DISK=/remote/%s.img\n' "$name" "$name"
done
```

수업의 실제 생성 단계에서는 CirrOS 이미지 복사 후 virt-install로 1 vCPU, 512 MiB VM을 생성했다. 원본에는 다음 옵션을 사용한 내용이 있다. 이미지·경로·도메인 이름·포맷·네트워크가 확인된 격리 실습 환경에서만 실행한다.

```bash
# 이미 준비한 VM 전용 디스크가 존재하는 경우의 예시
virt-install --connect qemu:///system \
    --name labvm-1 --vcpus 1 --memory 512 \
    --disk path=/remote/labvm-1.img \
    --import --noautoconsole --graphics none
```

실제 이미지 포맷을 조회하고 명시하는 것이 좋다. 네트워크도 사용하려는 libvirt 네트워크를 확인해 명시한다. 기존 이미지 파일 덮어쓰기, 마운트되지 않은 공유 스토리지에 파일 생성, VM 이름 충돌, 일부 VM만 생성된 상태에 대비해야 한다. 모든 대상에 대해 자원 한도 및 기존 디스크 경로를 확인하고, 각 생성 명령의 실패 여부를 검사한다.

## 7. 변수 참조 실수와 VM 생성 오류

![명령 치환 오타에서 이미지 누락으로 이어진 오류](../../images/kt-cloud-bootcamp-20260601/vm-error-chain.svg)

실습에서는 번호 변수 i를 참조할 때 ${i} 대신 $(i)를 사용했다. Bash는 i라는 명령을 실행하려 했지만 해당 명령이 없어 command not found가 발생했다. 잘못된 이미지 이름이 생성되어 virt-install이 올바른 파일을 찾지 못했다.

```text
i: command not found
Size must be specified for non existent volume
```

| 잘못된 형태 | 올바른 형태 |
| --- | --- |
| $(i) | ${i} 또는 $i |
| 번호가 빠진 이미지명 | VM 이름과 일치하는 번호 포함 파일명 |

```bash
i=3
vname=labvm
printf '%s\n' "${vname}-${i}.img"
```

실패하는 명령 치환이 인자 안에 있더라도 바깥 명령은 계속 실행될 수 있다. 따라서 이름을 별도로 계산해 출력하고 경로 검사 및 복사 성공을 검증한 뒤 생성한다.

원본에는 단일 VM testvm0601이 running, 3개 반복 VM testvm0601multi-1~3이 각각 running이고 해당 디스크 파일이 존재했다는 기록이 있다. 이름은 수업용 예시 이름이다. 실제 게스트 로그인, 네트워크·서비스 상태는 별도 검증이다.

```bash {class="copy-code"}
virsh -c qemu:///system list --all
virsh -c qemu:///system domstate labvm-1
virsh -c qemu:///system domblklist labvm-1 --details
```

> [!WARNING]
> 수업에는 강제 종료, 도메인 등록 해제, 이미지 파일 제거 절차도 기록돼 있다. 이는 데이터 삭제를 수반한다. 실제 운영에서는 정확한 대상과 디스크 공유·스냅샷·백업 상태를 검토하고 정상 종료를 우선한다. 등록 해제만으로 이미지가 삭제되는 것은 아니며 공유 디스크에 대한 일괄 삭제 명령은 공개 예시에서 제외했다.

## 8. OVS 인터넷 경로 장애

![compute의 관리망과 외부 경로 복구 구조](../../images/kt-cloud-bootcamp-20260601/ovs-route-topology.svg)

지난 실습에서 Open vSwitch(OVS)를 구성한 compute1과 compute2에서 외부 인터넷에 접근할 수 없는 문제가 있었다. storage 노드는 인터넷에 연결됐다. OVS 서비스·브리지·인터페이스·라우팅을 확인하여 외부 경로를 복구했다.

주소는 일관된 공개용 사설망 예시다.

| 대상 | 관리망 인터페이스 | 외부망 인터페이스 |
| --- | --- | --- |
| compute1 | ens192: 10.20.1.201/24 | vswitch01: 10.20.8.201/24 |
| compute2 | ens192: 10.20.1.202/24 | vswitch01: 10.20.8.202/24 |
| 외부 게이트웨이 | 해당 없음 | 10.20.8.2 |

Default Route(디폴트 라우트, 기본 경로)는 더 구체적으로 일치하는 경로가 없을 때 사용할 경로다. Gateway(게이트웨이)는 다음 네트워크로 전달하는 장치의 주소다. 일반적인 직접 연결 게이트웨이는 지정 인터페이스에서 도달할 수 있어야 한다.

```bash {class="copy-code"}
systemctl status openvswitch
ovs-vsctl show
ip -br addr
ip route
nmcli connection show --active
ip route get 192.0.2.10
```

원본에서 compute1은 기본 경로가 없었고 ens192와 다른 대역의 게이트웨이를 지정하려 한 실수가 있었다. 실제 외부 연결은 vswitch01의 주소를 통해 이뤄지므로 게이트웨이도 해당 경로에 설정해야 한다.

### 임시 복구와 영구 설정

원본에 기록된 임시 복구 흐름을 공개 주소로 바꾼 예시다. 아래는 콘솔 및 복구 경로를 확보하고 해당 주소와 기본 경로가 없는 전용 실습 환경에서 관리자가 적용할 수 있는 구조다. 이미 설정돼 있다면 추가하지 않는다.

```bash
ip link set dev vswitch01 up
ip addr add 10.20.8.201/24 dev vswitch01
ip route add default via 10.20.8.2 dev vswitch01
```

compute2는 고유 IP 10.20.8.202를 사용한다. ip 명령은 실행 중 커널 상태를 변경한다. 재부팅 후 유지 여부는 NetworkManager 프로필 등 영구 설정에서 확인해야 한다. File exists 오류는 해당 객체와 충돌하는 기존 항목이 있다는 뜻일 수 있으므로 올바른 값이 있는지 조회하며 성공으로 간주하지 않는다.

> [!WARNING]
> 기본 경로가 여러 개일 수 있고 정책 라우팅이나 metric(메트릭, 경로 선택 비용) 설정에 의해 다른 경로가 선택될 수도 있다. 무조건 replace 또는 flush를 실행하지 않는다. 원본에서 두 compute의 인터넷 연결 정상화가 기록됐지만 재부팅 이후 유지 여부와 정확한 서비스 중단 원인은 별도 확인되지 않았다.

## 9. 게이트웨이·외부 IP·DNS 점검

![인터넷 장애를 단계별로 좁히는 흐름](../../images/kt-cloud-bootcamp-20260601/connectivity-diagnostics.svg)

```bash
# 실제 실습망에서 해당 게이트웨이가 존재할 때
ping -c 3 -W 2 10.20.8.2
# 허용된 외부 테스트 대상의 IP
ping -c 3 -W 2 1.1.1.1
getent ahostsv4 example.com
```

| 결과 | 다음 조사 방향 |
| --- | --- |
| 게이트웨이 응답 없음 | OVS·포트·주소·ARP·ICMP 정책 |
| 게이트웨이 성공, 외부 IP 실패 | 상위 라우팅·NAT·방화벽 |
| 외부 IP 성공, 이름 조회 실패 | DNS 서버·resolver·이름 해석 |
| DNS 성공, HTTP 실패 | TCP 포트·TLS·서비스 상태 |

DNS(Domain Name System, 디엔에스)는 이름을 주소 등 DNS 레코드로 조회하는 체계다. getent는 시스템 이름 해석 경로를 사용하므로 DNS 외의 NSS 소스도 포함할 수 있다. DNS 자체를 확인하려면 설치된 dig 등의 도구로 해당 서버의 응답을 별도 확인한다.

```bash
cat /etc/resolv.conf
nmcli device show vswitch01
curl --connect-timeout 5 --max-time 15 -I https://example.com
```

원본에는 게이트웨이, 외부 IP, 도메인 ping 순서로 성공을 확인한 기록이 있다. 원본의 /etc/resolv.conf 직접 덮어쓰기 예시는 NetworkManager 등의 관리 상태와 충돌할 수 있어 그대로 재현하지 않는다. 일반적인 운영에서는 승인된 DNS 서버와 관리 프로필을 사용한다.

openvswitch 서비스 active만으로 실제 프레임 전달이 성공했다고 판단하지 않는다. 반대로 ping에 응답하지 않는다는 사실만으로 인터넷 전체가 불가능하다고 확정할 수도 없다.

## 10. Ansible의 역할과 멱등성

![목표 상태 비교와 필요한 변경만 수행](../../images/kt-cloud-bootcamp-20260601/idempotency.svg)

Idempotency(아이덤포턴시, 멱등성)는 같은 조건에서 같은 작업을 반복해도 목표 상태가 불필요하게 다시 바뀌지 않는 성질이다. 예를 들어 httpd가 없을 때 설치하고 이미 원하는 상태라면 설치를 반복하지 않는다.

| 목적 | 상태 표현 |
| --- | --- |
| 패키지 설치 | state: present |
| 패키지 제거 | state: absent |
| 서비스 실행 | state: started |
| 서비스 중지 | state: stopped |
| 서비스 재시작 | state: restarted |

restarted는 호출할 때 재시작하는 작업이므로 started와 다르다. present는 원하는 패키지가 존재하도록 한다는 뜻이지 모든 환경에서 특정 버전의 완전한 일관성이나 최신 버전을 보장한다는 뜻은 아니다. latest나 변경되는 Git 브랜치의 목표는 시간에 따라 달라질 수 있다.

Bash에서도 조건 검사와 상태 비교를 직접 구현하면 멱등성 있는 작업을 작성할 수 있다. Ansible이라고 모든 모듈과 작업이 자동으로 멱등적인 것은 아니다. 특히 shell/command는 실행 자체가 목적이기 때문에 조건이나 creates/removes, changed_when 등을 상황에 맞게 지정한다.

IaC(Infrastructure as Code, 아이에이씨)는 인프라와 관련 구성을 코드로 관리하는 접근이다. Provisioning(프로비저닝)은 서버·네트워크 같은 자원을 준비하는 과정이고 Configuration Management(컨피규레이션 매니지먼트, 구성관리)는 OS·패키지·서비스 설정을 유지하는 과정이다.

| 도구 | 중심 역할 |
| --- | --- |
| Terraform | Provider와 상태 기반 인프라 자원 관리 |
| CloudFormation | AWS 스택 기반 자원 관리 |
| OpenStack Heat | OpenStack 오케스트레이션 |
| Ansible | 순서 있는 작업과 상태 기반 모듈로 구성관리·자동화 |

Terraform은 선언적 구성과 상태, 의존 관계를 이용해 변경 계획을 계산한다. Ansible Playbook은 작업 순서를 정의하지만 모듈 안에서는 원하는 상태를 선언하는 경우가 많다. 두 도구를 완전히 선언적/절차적으로 양분하지 않는다. Ansible도 클라우드 모듈로 프로비저닝할 수 있으며 Terraform이 모든 소프트웨어 구성관리를 대신하는 것도 아니다.

## 11. Control Node와 Managed Node

![Ansible 제어 노드, Inventory, SSH 및 대상 서버](../../images/kt-cloud-bootcamp-20260601/ansible-control.svg)

Control Node(컨트롤 노드)는 Ansible을 실행하는 관리 서버다. Managed Node(매니지드 노드)는 관리 대상 서버다. 원본에서는 storage 노드를 mgmt 관리 노드로 사용하여 compute1·compute2를 관리했다.

Agentless(에이전트리스)는 대상에 Ansible 상주 에이전트를 설치하지 않는 일반적인 운영 구조를 말한다. 일반 Linux 대상에는 SSH 서버와 호환되는 Python 등이 필요하다. 모든 대상과 모듈이 동일한 Python/SSH 요구사항을 갖는 것은 아니다.

수업에서는 EPEL 저장소와 DNF를 이용해 Ansible을 설치하고 /etc/ansible의 ansible.cfg, hosts, roles 위치를 확인했다. 현재 설치 방식과 지원 Python 버전은 사용할 ansible-core 및 배포판 공식 문서를 확인한다. 예전 Rocky 8의 platform-python을 최신 ansible-core가 반드시 지원한다고 가정하지 않는다.

```bash
ansible --version
ansible-config dump --only-changed
ansible-doc ansible.builtin.ping
```

설정 파일의 실제 경로는 ansible --version에서 확인한다. 구성과 변수에 비밀정보가 있을 수 있으므로 전체 출력 공개에 주의한다.

## 12. SSH 키 기반 접속과 권한 상승

![SSH 인증과 sudo 권한 상승을 분리](../../images/kt-cloud-bootcamp-20260601/ssh-become.svg)

SSH(Secure Shell, 에스에스에이치)는 암호화된 원격 접속 프로토콜이다. Public Key(퍼블릭 키, 공개키)는 대상 서버의 authorized_keys에 등록하고, Private Key(프라이빗 키, 개인키)는 제어 노드에서 안전하게 보관한다. Host Key(호스트 키)는 반대로 접속 대상 서버의 신원을 확인한다.

원본에서는 root가 생성한 키를 실습 사용자 SSH 디렉터리로 옮기고 소유자·권한을 조정했다. 새 운영에서는 처음부터 실제 자동화 계정이 전용 키를 만들고 관리하는 편이 명확하다. 원본 키·암호·무제한 sudo 설정은 공개하지 않는다.

```bash
# 관리 노드의 자동화 사용자에서 실행
install -d -m 700 "$HOME/.ssh"
# 새 전용 파일명, 기존 파일이 없는지 먼저 확인
ssh-keygen -t ed25519 -f "$HOME/.ssh/ansible_lab"
```

FIPS 정책 등 환경에 따라 지원 알고리즘을 확인한다. 대화형 키 생성 시 passphrase를 사용할 수 있고 ssh-agent 또는 승인된 비밀 관리 체계를 사용한다. 기존 키를 덮어쓰지 않는다.

```sshconfig
Host compute1-lab
    HostName 192.0.2.11
    User labadmin
    IdentityFile ~/.ssh/ansible_lab
    IdentitiesOnly yes
Host compute2-lab
    HostName 192.0.2.12
    User labadmin
    IdentityFile ~/.ssh/ansible_lab
    IdentitiesOnly yes
```

위 IP는 RFC 5737 문서용 주소이고 실제로 연결할 수 있는 서버 주소가 아니다. 실제 환경에 맞춰 공개키를 승인된 방식으로 등록하고 신뢰할 수 있는 별도 경로에서 호스트 키 지문을 확인한다. Host Key Checking을 무조건 끄지 않는다.

```bash
ssh compute1-lab hostname
ssh compute2-lab hostname
```

SSH 인증은 로그인할 사용자 확인이고 become(비컴, 권한 상승)은 접속 후 작업 권한을 바꾸는 기능이다. 시스템 패키지 설치에는 대개 관리자 권한이 필요하다. sudo 정책을 검토하며 -K는 become 암호 입력을 요청할 때 사용한다. 평문 암호를 Inventory에 저장하지 않는다.

## 13. Inventory와 그룹별 대상 지정

![한 호스트가 여러 Inventory 그룹에 속할 수 있는 구조](../../images/kt-cloud-bootcamp-20260601/inventory-groups.svg)

Inventory(인벤토리)는 관리 대상 서버와 그룹, 접속 변수 등의 정보를 제공한다. 원본에서는 /etc/ansible/hosts에 compute1·compute2를 등록하고 seoul·jeju 등 그룹별로 작업했다. 아래는 공개용 별도 INI Inventory 예시다.

```ini
[seoul]
compute1 ansible_host=192.0.2.11

[jeju]
compute2 ansible_host=192.0.2.12

[compute:children]
seoul
jeju

[compute:vars]
ansible_user=labadmin
ansible_ssh_private_key_file=~/.ssh/ansible_lab
```

[compute:children]은 compute 그룹에 다른 그룹을 포함시키는 표현이다. 동일한 Inventory 호스트가 여러 그룹에 들어갈 수 있다. 해당 그룹 변수들은 실제 계정·키·대상 호스트 주소로 교체한다.

```bash
ansible-inventory -i inventory.ini --graph
ansible -i inventory.ini compute --list-hosts
ansible -i inventory.ini jeju --list-hosts
```

all은 해당 Inventory의 전체 대상이다. localhost는 별도 정의가 없는 경우 암묵적 localhost로 처리될 수 있으며, 일반적으로 all 그룹에 자동 포함되지 않는다. localhost를 직접 지정하면 제어 노드에 작업이 실행될 수 있으므로 주의한다.

원본에서는 별도 compute.lst의 그룹 이름에 하이픈을 사용하고 명령에서 그룹 이름도 오타가 나 파싱 실패와 대상 패턴 불일치 메시지가 발생했다. 하이픈 경고 자체가 반드시 파싱 실패의 단일 원인은 아니다. 파일 형식·인코딩·실제 내용·Inventory 플러그인과 패턴 오타를 분리해 점검한다.

```bash
ansible-inventory -i ./inventory.ini --list
ansible -i ./inventory.ini compute --list-hosts
```

유효한 변수 이름처럼 밑줄을 사용한 그룹명을 권장한다. --list 출력에는 Inventory 변수와 비밀값이 포함될 수 있어 공개 로그에는 필요한 부분만 남긴다. 잘못된 Inventory로 실행되지 않도록 절대 또는 명확한 상대 경로를 사용한다.

## 14. ICMP ping과 Ansible ping

![네트워크 확인과 Ansible 실행 가능 여부 비교](../../images/kt-cloud-bootcamp-20260601/ping-comparison.svg)

```bash
ansible -i inventory.ini compute -m ansible.builtin.ping
```

| 비교 | 일반 ping | Ansible ping |
| --- | --- | --- |
| 확인 | ICMP Echo 응답 | 접속 및 Python 모듈 실행 |
| 성공 표시 | 응답 및 손실 통계 | ping: pong |
| 권한 상승 확인 | 아니오 | 기본 ping만으로는 보장 안 됨 |
| 서비스 상태 | 별도 검사 | 별도 검사 |

원본에는 두 compute의 SUCCESS, changed:false, ping:pong과 platform-python 인터프리터 발견 기록이 있다. 이는 해당 시점에 Ansible 실행이 가능했다는 의미다. 지금 환경에서 동일 버전으로 재실행한 결과는 아니다.

SSH 연결은 되지만 Ansible ping이 실패한다면 Python 버전·경로·대상 임시 디렉터리 권한 등을 확인한다. UNREACHABLE은 연결 또는 접속 단계 문제, FAILED는 작업 실행 단계 실패일 수 있다. 상세 원인에 따라 구분한다.

## 15. ad-hoc으로 httpd 설치와 서비스 관리

Ad-hoc(애드혹)은 필요한 작업을 즉시 실행하는 단일 명령 방식이다. Module(모듈)은 패키지 설치나 파일 복사처럼 구체적인 작업을 수행하는 Ansible 단위다. FQCN(Fully Qualified Collection Name, 완전 수식 컬렉션 이름)은 ansible.builtin.dnf처럼 모듈의 소속까지 지정하는 표기다.

![Ansible 설치 권한 오류와 become 해결](../../images/kt-cloud-bootcamp-20260601/adhoc-web.svg)

원본의 첫 dnf 실행은 일반 사용자로 실행되어 root 권한 필요 오류가 발생했다. -b를 추가하고 두 compute에 httpd가 설치됐다는 결과가 남아 있다.

```text
FAILED
This command has to be run under the root user.
```

아래는 당시 동작을 명확한 Inventory와 대상 그룹으로 정리한 예시다. 실제 테스트 환경에서는 패키지 출처와 설치·sudo 승인을 확인한다.

```bash
ansible -i inventory.ini compute --list-hosts
ansible -i inventory.ini compute -m ansible.builtin.dnf \
    -a 'name=httpd state=present' -b --check
```

--check는 지원하는 모듈에서 변경을 예측한다. 모든 모듈·외부 시스템에서 부작용 없는 완전한 시뮬레이션을 보장하지는 않는다.

```bash
ansible -i inventory.ini compute -m ansible.builtin.dnf \
    -a 'name=httpd state=present' -b
ansible -i inventory.ini compute -m ansible.builtin.service \
    -a 'name=httpd state=started enabled=true' -b
```

| 항목 | 의미 |
| --- | --- |
| -m | 모듈 선택 |
| -a | 모듈 인자 |
| -b | become 사용 |
| state=started | 서비스 실행 상태 |
| enabled=true | 시스템 시작 시 활성화하도록 설정 |

원본에서는 실습을 위해 firewalld를 중지했다. 운영에서는 방화벽 전체 비활성화 대신 승인된 인터페이스·zone·원격 주소 범위에서 필요한 HTTP 포트만 허용하는 정책을 사용한다. SELinux도 기본적으로 유지하며 올바른 보안 컨텍스트를 적용한다.

## 16. 웹 문서 복사와 그룹별 중지

원본에서는 일반 사용자로 전환했으나 작업 디렉터리가 /root에 남아 index.html 생성 시 Permission denied가 발생했다. 사용자 홈으로 이동하여 파일을 작성했다.

```bash
cd "$HOME" || exit 1
pwd
printf '%s\n' '<!doctype html><title>Lab</title><h2>ANSIBLE TEST PAGE</h2>' > index.html
```

copy 모듈은 기본적으로 제어 노드의 src 파일을 대상 노드의 dest로 복사한다. 아래 명령은 기존 웹 문서 교체를 수반하므로 전용 웹 실습 서버에서만 실행한다.

```bash
ansible -i inventory.ini compute -m ansible.builtin.copy \
    -a 'src=./index.html dest=/var/www/html/index.html owner=root group=root mode=0644 backup=true' \
    -b --check
```

```bash
ansible -i inventory.ini compute -m ansible.builtin.copy \
    -a 'src=./index.html dest=/var/www/html/index.html owner=root group=root mode=0644 backup=true' -b
```

| 결과 항목 | 설명 |
| --- | --- |
| changed | 모듈이 변경을 보고했는지 |
| dest | 대상 경로 |
| mode | 파일 권한 |
| owner/group | 소유자 및 그룹 |
| checksum | 파일 비교 등에 쓰는 해시 |
| secontext | SELinux 보안 컨텍스트 |

원본에는 ANSIBLE TEST PAGE 브라우저 확인 및 copy 모듈의 변경 결과가 기록됐다. 이후 jeju 그룹만 httpd를 중지하자 해당 노드 웹 접속에서 ERR_CONNECTION_REFUSED가 나타났다. 웹 서비스 중지에 따른 결과와 네트워크 자체의 장애를 구분하는 사례다.

```bash
# 서비스 중지는 허가된 단독 실습 대상에서만
ansible -i inventory.ini jeju --list-hosts
ansible -i inventory.ini jeju -m ansible.builtin.service \
    -a 'name=httpd state=stopped' -b
```

정상화가 필요하면 동일 대상에 state=started를 지정한다. 실제 HTTP 점검은 외부 사용자와 동일한 접근 경로에서도 수행한다. 연결 거부가 항상 프로세스 정지의 증거는 아니고 방화벽의 reject 등 다른 원인도 있을 수 있다.

## 17. 종료 코드와 원격 작업 결과 해석

원본에서는 기본 Inventory를 사용해 httpd를 제거한 뒤 rpm -q httpd로 확인했다. 두 서버에 package httpd is not installed와 rc=1이 표시되고 Ansible이 FAILED로 기록했다.

```bash
ansible -i inventory.ini compute -m ansible.builtin.command \
    -a 'rpm -q httpd'
```

조회 대상이 없다는 출력과 비정상 반환 코드, 실제 명령 실행 오류를 구분한다. 위 명령의 목적이 제거 확인이라면 미설치 결과를 기대할 수 있지만 rc=1만으로 모든 오류를 정상 처리해서는 안 된다. 무조건 || true로 오류를 숨기는 대신 패키지 사실 정보를 수집하여 기대 상태와 비교하는 방식이 더 명확하다.

```yaml
---
- name: Verify Apache package absence
  hosts: compute
  gather_facts: false
  tasks:
    - name: Read installed packages
      ansible.builtin.package_facts:
        manager: auto
    - name: Assert package is absent
      ansible.builtin.assert:
        that:
          - "'httpd' not in ansible_facts.packages"
```

이는 보완 예시이며 당일 실제 작성한 test.yml과는 별개다. 대상 시스템의 패키지 관리자 및 Python 라이브러리 요구사항을 확인한다.

원본에는 compute 및 localhost를 종료시키려 한 명령과 SSH 연결 종료 메시지가 있다. 전원 종료 작업에서는 연결 끊김이 발생할 수 있지만 그 자체로 전원 상태를 입증하지 못한다. 하이퍼바이저 또는 별도 관리 채널에서 종료 상태를 확인한다. 모든 노드나 제어 노드를 한꺼번에 종료하는 실행 명령은 공개 재현 코드에서 제외한다.

## 18. 첫 Ansible Playbook과 YAML

![Inventory, Playbook, Task와 Module 연결](../../images/kt-cloud-bootcamp-20260601/playbook-structure.svg)

Playbook(플레이북)은 실행할 대상과 작업을 YAML로 정의한 파일이다. YAML(YAML Ain't Markup Language, 야믈)은 사람이 읽기 쉬운 데이터 표현 방식이다. 스페이스 들여쓰기와 리스트·매핑 구조가 중요하다. Tab으로 들여쓰기를 구성하지 않는다.

원본 test.yml은 전체 compute 대상의 httpd 설치를 정의했다. 다음은 대상 범위를 명시하고 모듈 FQCN으로 표현한 동일 목적의 예시다.

```yaml
---
- name: Install Apache web server
  hosts: compute
  become: true
  tasks:
    - name: Ensure httpd is installed
      ansible.builtin.dnf:
        name: httpd
        state: present
```

| 키 | 역할 |
| --- | --- |
| - name | Play 이름 |
| hosts | Inventory 대상 패턴 |
| become | 권한 상승 |
| tasks | 실행할 작업 목록 |
| ansible.builtin.dnf | 사용할 모듈 |
| name/state | 모듈 인자 |

YAML에서 같은 깊이의 키는 같은 들여쓰기를 사용한다. 목록의 각 항목은 -로 시작하고 문자열에 콜론·특수문자가 들어갈 때에는 필요에 따라 인용한다. 권한 같은 숫자 문자열(예: '0644')은 모호한 숫자 파싱을 피하도록 문자열로 지정한다.

```bash
ansible-playbook -i inventory.ini test.yml --syntax-check
ansible-playbook -i inventory.ini test.yml --list-hosts
ansible-playbook -i inventory.ini test.yml --list-tasks
ansible-playbook -i inventory.ini test.yml --check
```

구문 검사는 YAML/Playbook 형식 검증을 돕지만 실제 모듈 실행과 동일하지 않다. --check에서 모든 변경이 예측되는 것도 아니며 지원 여부, 조건과 결과 변수를 확인한다. 실제 적용은 대상과 영향을 검토한 다음 진행한다.

```bash
ansible-playbook -i inventory.ini test.yml
```

기본 linear 전략에서 각 작업은 호스트 배치에 대해 진행된 뒤 다음 작업으로 넘어간다. 전략·serial·forks 등으로 실행 흐름을 조정할 수 있다. 당일에는 기본 Playbook 구조를 공부했다.

## 19. Gathering Facts와 PLAY RECAP

![호스트별 작업 결과와 변경 여부 해석](../../images/kt-cloud-bootcamp-20260601/play-recap.svg)

Facts(팩츠)는 대상 시스템에서 수집한 OS·네트워크·하드웨어 등의 정보다. 기본적으로 Playbook 시작 시 Gathering Facts가 실행된다. 이 정보는 이후 배포판별 분기에 활용할 수 있다.

원본 test.yml 실행은 두 compute 모두 다음 요약으로 기록됐다. 호스트 이름만 공개 예시로 정리했다.

```text
PLAY RECAP
compute1 : ok=2 changed=1 unreachable=0 failed=0 skipped=0 rescued=0 ignored=0
compute2 : ok=2 changed=1 unreachable=0 failed=0 skipped=0 rescued=0 ignored=0
```

| 결과 | 해석 |
| --- | --- |
| ok=2 | 성공한 작업 두 개(변경한 작업 포함) |
| changed=1 | 그중 변경을 보고한 작업 하나 |
| unreachable=0 | 연결 불가 상태 없음 |
| failed=0 | 실패한 작업 없음 |
| skipped | 조건 등의 이유로 실행하지 않은 작업 |
| rescued | 실패 후 rescue 처리된 작업 |
| ignored | 실패를 무시하도록 처리된 작업 |

이날에는 Facts 수집과 httpd 설치 성공 기록이 있다. 동일 Playbook을 다시 실행할 때 이미 목표 상태이고 다른 조건이 바뀌지 않았다면 changed=0이 기대된다. 다만 원본에는 두 번째 실행의 실제 recap 결과가 별도로 확인되지 않아 멱등성 재실행 성공을 실제 관찰처럼 표현하지 않는다.

## 20. 수업 결과와 다음 검증

| 영역 | 확인된 기록 |
| --- | --- |
| Bash 메뉴 | 작성 방식 및 기능별 시험 절차 |
| VM 반복 | 단일 VM 1개 및 반복 VM 3개 running·디스크 존재 |
| OVS | vswitch01 주소·기본 경로 복구, 양쪽 인터넷 정상화 기록 |
| Ansible | SSH 접속 및 pong, 패키지 권한 오류 해결 |
| 웹서버 | 페이지 확인, copy 변경, 특정 그룹 중지 후 연결 거부 |
| 패키지 제거 | rpm 미설치 메시지와 rc=1 |
| 원격 종료 | SSH 연결 종료 메시지, 실제 전원 상태 별도 |
| 첫 Playbook | 두 compute ok=2 changed=1 failed=0 unreachable=0 |
| 미확인 | 재부팅 영구 경로, VM 게스트 상태, 재실행 changed=0, 원격 전원 상태 |

관리 메뉴와 VM 이름 계획 예시는 원본에 있던 위험한 변경을 안전하게 분리한 신규 학습 코드다. 실제 계정·VM·Ansible 대상 서버를 변경하거나 원본 첨부자료를 모두 대조한 것은 아니다. 운영에서는 구문, 대상 범위, 적용 결과, 서비스 응답을 별도 검증해야 한다.

오늘의 핵심은 반복을 줄이는 것에서 그치지 않고 어떤 서버에 어떤 권한으로 무엇을 변경했는지 관리하는 것이다. 다음 학습에서는 Ansible의 파일 관리 모듈과 Handler, Facts 기반 조건 분기로 구성관리를 확장한다.

## 참고 자료

- [GNU Bash Reference Manual](https://www.gnu.org/software/bash/manual/bash.html)
- [ip-route(8)](https://man7.org/linux/man-pages/man8/ip-route.8.html)
- [Open vSwitch documentation](https://docs.openvswitch.org/en/latest/)
- [Ansible - ad hoc commands](https://docs.ansible.com/projects/ansible/latest/command_guide/intro_adhoc.html)
- [Ansible - ping module](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/ping_module.html)
- [Ansible - dnf module](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/dnf_module.html)
- [Ansible - copy module](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/copy_module.html)
- [Ansible - service module](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/service_module.html)
- [Ansible - shell module](https://docs.ansible.com/projects/ansible/latest/collections/ansible/builtin/shell_module.html)
- [Ansible - playbooks](https://docs.ansible.com/projects/ansible/latest/user_guide/playbooks_intro.html)
- [Ansible - inventory plugins](https://docs.ansible.com/projects/ansible/latest/plugins/inventory.html)
