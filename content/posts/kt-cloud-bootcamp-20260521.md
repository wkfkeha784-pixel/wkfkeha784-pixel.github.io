---
title: "05.21 - Linux 서비스 운영, 권한 관리 및 SSH 자동화 기초"
date: 2026-12-03
draft: false
record_period: "학습일 2026.05.21"
description: "Shell Script와 PATH, Linux 부팅·마운트, Apache 포트 변경 장애와 SELinux, 사용자·파일 권한 및 SSH 키 인증·원격 명령 실습."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 2주차"]
record_type: "daily"
study_date: "2026-05-21"
tags: ["KT Cloud Bootcamp", "Linux", "Bash", "systemd", "Apache", "SELinux", "SSH", "Ansible", "Security"]
---

전날 Rocky Linux 서버 두 대를 설치하고 초기 접속 환경을 준비했다. 오늘은 서버에 서비스를 올리고 접근이 안 될 때 원인을 찾아보는 실습을 진행했다. 파일을 읽을 수 있는데 수정할 수 없는 이유도 확인했고, 마지막에는 SSH 키와 접속 설정을 이용해 다른 서버의 명령을 실행했다.

실습은 전날 준비한 VMware 환경의 Rocky Linux 8.10 서버를 기반으로 한다. 아래 IP 주소는 공개용 사설 대역으로 치환했으며, 이름 입력값·계정과 키 경로는 설명용으로 재구성했다. 당시 기록에 남은 결과와 운영 환경에서 적용할 예시는 구분했다.

[부트캠프 2주차 학습기록](../kt-cloud-bootcamp-week-02/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. Shell 명령어를 연결하는 방법

Shell은 명령어를 해석하는 프로그램이다. Bash에서 명령어를 조합할 때는 실행 순서뿐 아니라 앞 명령의 종료 상태와 데이터가 어디로 전달되는지도 고려한다.

| 표현 | 동작 |
| --- | --- |
| cmd1 ; cmd2 | 일반적으로 첫 명령 성공 여부와 무관하게 다음 명령 실행 |
| cmd1 && cmd2 | 첫 명령의 종료 상태가 0일 때만 다음 명령 실행 |
| `cmd1 \|\| cmd2` | 첫 명령이 0이 아닐 때 다음 명령 실행 |
| $? | 직전 명령 또는 파이프라인의 종료 상태 |
| Pipe | 앞 명령의 표준 출력을 뒤 명령의 표준 입력에 연결 |
| $(command) | 명령의 표준 출력을 문자열로 치환 |

다음은 종료 상태를 직접 비교하는 재현 예시다.

```bash
false; printf 'second command\n'
false && printf 'not executed\n'
true && printf 'success\n'
false
printf 'exit status: %s\n' "$?"
```

종료 상태 0은 일반적으로 성공을 뜻한다. 127은 Shell에서 명령을 찾지 못했을 때 흔히 볼 수 있는 값이다. grep의 1은 일치하는 줄이 없다는 의미일 수도 있으므로 모든 0 이외 값을 동일한 장애로 해석하지 않는다.

파이프라인의 종료 상태는 기본적으로 마지막 명령의 상태다. Bash의 pipefail 옵션을 사용하면 중간 명령 실패를 감지하는 데 도움이 된다. 단, 의도적으로 0 이외의 상태를 반환하는 명령도 있으므로 스크립트에서 결과를 구체적으로 처리해야 한다.

### 필드 추출과 변수

IFS (Internal Field Separator)는 Bash가 단어 분리나 read 입력 등을 처리할 때 사용하는 구분자다. awk의 -F 옵션은 awk 자체의 입력 필드 구분자를 지정한다. 두 기능은 구분해서 이해해야 한다.

```bash
getent passwd root
getent passwd root | awk -F ':' '{print $1, $3, $6}'
home_dir=$(getent passwd root | awk -F ':' '{print $6}')
printf '%s\n' "$home_dir"
```

/etc/passwd의 일곱 필드 중 1은 사용자 이름, 3은 UID, 6은 홈 디렉토리다. x는 일반적으로 암호 관련 정보가 /etc/shadow에 따로 있다는 표시다. shadow의 암호 해시를 출력하거나 공유할 필요는 없다.

## 2. Shell Script와 PATH

![Shell 명령어 해석과 PATH 검색](../../images/kt-cloud-bootcamp-20260521/shell-path.svg)

수업에서 이름을 입력받아 출력하는 test1.sh 스크립트를 만들고 실행했다. 다음은 개인 이름을 제외하고 read와 printf를 이용해 재구성한 예시다. 일반 사용자로 새 실습 디렉토리에서 실행한다.

```bash
lab=$(mktemp -d)
cd "$lab"
cat > test1.sh <<'EOF'
#!/bin/bash
printf 'Input your name: '
IFS= read -r name || exit 1
printf 'Your name is %s\n' "$name"
EOF
chmod u+x test1.sh
./test1.sh
```

예시 출력:

```text
Input your name: student
Your name is student
```

원본에는 입력한 이름이 출력된 기록이 있다. 위 출력의 student는 공개용 예시다.

| 구성 | 의미 |
| --- | --- |
| #!/bin/bash | 실행 가능한 스크립트를 직접 실행할 때 사용할 인터프리터 지정 |
| read -r | 역슬래시를 특수 이스케이프로 처리하지 않고 입력 읽기 |
| chmod u+x | 소유자에게 실행 권한 추가 |
| ./test1.sh | 현재 디렉토리의 파일을 경로로 지정하여 실행 |
| bash test1.sh | Bash를 직접 실행하고 파일을 스크립트로 읽기 |

name이라는 변수는 name 명령어가 아니다. 변수를 참조하려면 $name처럼 확장한다. 원본에서는 name을 단독으로 입력했을 때 command not found가 발생했다.

PATH는 외부 명령의 실행 파일을 찾기 위한 디렉토리 목록이다. Bash는 별칭 확장, 함수, 내장 명령 및 캐시 등을 고려하므로 모든 명령이 항상 PATH만 검색하는 것은 아니다. 슬래시가 포함된 경로를 명시하면 PATH를 통한 검색과 구분된다.

```bash
printf '%s\n' "$PATH"
type -a ls
command -v bash
type -a printf
```

원본에서는 test1.sh를 /usr/bin/name으로 이동한 뒤 name만 입력해 실행했다. 운영에서는 패키지 관리자가 사용하는 /usr/bin을 임의 수정하기보다 사용자 전용 ~/.local/bin 또는 관리자가 관리하는 /usr/local/bin을 검토한다. 쓰기 권한이 과도한 디렉토리나 현재 디렉토리를 PATH 앞에 넣으면 다른 실행 파일을 의도치 않게 실행할 수 있다.

## 3. Linux 부팅 과정과 systemd

![Linux 부팅 과정과 주요 장애 구간](../../images/kt-cloud-bootcamp-20260521/boot-flow.svg)

Linux의 대표적인 부팅 흐름은 Firmware, Boot Loader, Kernel, 초기 사용자 공간, 실제 루트 파일시스템, PID 1 및 서비스 실행으로 이어진다.

| 단계 | 역할 |
| --- | --- |
| BIOS / UEFI | 펌웨어에서 하드웨어 초기화 및 부팅 대상 선택 |
| GRUB2 | 커널과 초기 RAM 파일시스템을 로드하고 부팅 옵션 전달 |
| Kernel | CPU·메모리·장치·프로세스 등 시스템 자원 초기화 |
| initramfs | 실제 루트 파일시스템을 찾고 접근하기 위한 초기 사용자 공간 |
| switch_root 등 | 실제 루트 파일시스템으로 전환 |
| systemd | PID 1로서 unit의 의존 관계와 서비스 상태 관리 |
| Target | 관련 unit을 묶고 부팅 목표와 동기화 지점을 정의 |

initramfs에도 systemd가 사용될 수 있다. 위 순서는 전체 구조를 이해하기 위한 대표 흐름이며, 모든 서비스가 한 줄씩 직렬로 시작된다는 의미는 아니다. systemd는 의존성과 순서 관계에 따라 여러 unit을 병렬로 시작할 수 있다.

### Runlevel과 Target

| 과거 SysV runlevel | systemd의 대표 대응 |
| --- | --- |
| 0 | poweroff.target |
| 1 | rescue.target |
| 3 | multi-user.target |
| 5 | graphical.target |
| 6 | reboot.target |

일부 배포판의 과거 runlevel 의미는 다를 수 있다. graphical.target은 일반적으로 multi-user.target을 포함하고 그래픽 로그인 환경을 추가한다.

원본에서는 server1의 기본 Target을 multi-user.target으로 변경하고 재부팅했다. 다음 명령으로 설정과 실제 실행 상태를 구분해 확인할 수 있다.

```bash
systemctl get-default
readlink -f /etc/systemd/system/default.target
systemctl list-units --type=target --state=active
systemctl --failed
journalctl -b -p err --no-pager
```

set-default는 다음 정상 부팅에서 사용할 기본 Target을 변경한다. 즉시 전환하는 isolate는 다른 unit을 중지할 수 있어 운영 서버에서 별도 영향 검토가 필요하다. 기본 Target을 변경할 때도 기존 값을 기록하고 콘솔 접근 및 복구 방법을 확보한다.

```bash
# 실습 VM에서만, 기존 기본 target을 기록한 후 변경
sudo systemctl set-default multi-user.target
systemctl get-default
```

다음 부팅에서 설정이 반영되는지 확인한다. GUI가 없다는 사실만으로 모든 서비스가 정상이라고 판단하지 않는다.

## 4. DVD-ROM과 Mount

![장치와 마운트 지점의 관계](../../images/kt-cloud-bootcamp-20260521/mount.svg)

Mount는 파일시스템을 Linux의 디렉토리 트리에 연결하는 동작이다. 이날 VMware의 가상 DVD-ROM을 /dev/sr0 장치로 확인하고 Rocky Linux 설치 미디어를 디렉토리에 마운트했다.

| 구분 | 의미 |
| --- | --- |
| /dev/sr0 | 커널이 인식한 광학 드라이브의 블록 장치 |
| 파일시스템 | 장치 또는 이미지에 저장된 데이터 구조 |
| Mount point | 파일시스템이 연결되는 디렉토리 |
| /etc/fstab | 부팅 시 또는 mount -a 사용 시 참조할 마운트 설정 |

원본 실습의 마운트 지점은 /root/lab0521/dvd였다. 아래는 새 임시 디렉토리를 사용하는 재현 예시다. 설치 ISO가 가상 DVD 장치에 연결되어 있고 다른 용도로 사용 중이지 않은지 먼저 확인한다.

```bash
lsblk -f
findmnt -S /dev/sr0
dvd_dir=$(mktemp -d)
sudo mount -o ro /dev/sr0 "$dvd_dir"
findmnt --mountpoint "$dvd_dir"
ls "$dvd_dir"
```

원본에서는 AppStream, BaseOS, EFI, images 등의 설치 미디어 내용을 확인하는 예가 기록되어 있다. 실제 미디어 종류와 파일 목록은 환경에 따라 달라질 수 있다.

사용을 마쳤다면 마운트 지점 밖에서 해제한다.

```bash
if sudo umount "$dvd_dir"; then
  findmnt --mountpoint "$dvd_dir"
  rmdir "$dvd_dir"
fi
```

해제 후 findmnt에서 해당 지점이 나오지 않으면 마운트가 남아 있지 않은지 확인할 수 있다. 기존 디렉토리에 파일이 있었다면 마운트 중에는 그 파일들이 가려질 수 있다. target is busy 오류가 발생하면 해당 경로를 사용 중인 프로세스나 작업 디렉토리를 점검한다. 강제 해제를 먼저 시도하지 않는다.

## 5. Vim과 Apache 웹서버

Vim은 설정 파일을 텍스트로 관리하는 Linux 환경에서 자주 사용하는 편집기다.

| 명령 | 기능 |
| --- | --- |
| i / Esc | 입력 모드 진입 / 일반 모드 복귀 |
| :w / :q | 저장 / 종료 |
| :wq / :q! | 저장 후 종료 / 변경을 버리고 종료 |
| dd / yy / p | 줄 삭제 / 복사 / 붙여넣기 |
| u / Ctrl+r | 실행 취소 / 다시 실행 |
| /pattern | 검색 |
| :set number | 줄 번호 표시 |
| :%s/old/new/gc | 파일 전체 치환, 각 항목 확인 |

원본에는 .swp 파일도 언급되어 있다. 편집 중 비정상 종료가 발생했을 때 복구 정보로 사용할 수 있으므로 다른 편집 세션이 살아 있는지 확인하지 않고 삭제하지 않는다.

Rocky Linux에서 Apache HTTP Server는 httpd 패키지와 서비스로 관리한다. 원본에서는 설치 후 httpd 설정 및 프로세스를 확인하고 /var/www/html/index.html에 테스트 문구를 작성했다.

| 구성 | 역할 |
| --- | --- |
| /etc/httpd/conf/httpd.conf | 주요 Apache 설정 파일 |
| Listen 80 | HTTP 요청을 기다릴 주소·포트 설정 |
| DocumentRoot | 웹 콘텐츠 파일을 찾는 기준 디렉토리 |
| DirectoryIndex | 디렉토리 URL 요청 시 기본 문서 후보 |
| httpd.service | systemd에서 관리하는 Apache 서비스 |

다음 명령은 실습 VM에서 패키지 설치와 서비스 상태를 확인하는 예시다.

```bash
sudo dnf install httpd
sudo apachectl configtest
sudo systemctl start httpd
systemctl status httpd --no-pager
sudo ss -lntp
curl -i http://127.0.0.1/
```

원본에서 curl localhost 결과로 test page가 표시된 것은 실제 기록이다. HTTP 응답 코드 전체와 지연 시간은 남아 있는 결과에서 측정하지 않았다.

프로세스는 실행 중인 프로그램의 인스턴스이며, 데몬은 일반적으로 백그라운드에서 서비스를 제공한다. ps -ef로 프로세스 목록을 보거나 pgrep -a httpd로 Apache 프로세스를 찾을 수 있다. 서비스가 active 상태인지와 실제 HTTP 응답이 오는지는 다른 검증 항목이다.

## 6. 서비스가 실행되는데 외부에서 접속하지 못하는 경우

![서비스 내부 응답과 외부 네트워크 접근 제어](../../images/kt-cloud-bootcamp-20260521/httpd-access.svg)

오전 실습에서는 서버 내부의 curl localhost는 성공했지만 외부 브라우저에서 접속되지 않았다. firewalld를 중지한 뒤 외부 브라우저에 test page가 표시되었다고 원본에 기록되어 있다.

| 확인 결과 | 의미 |
| --- | --- |
| localhost HTTP 응답 성공 | 적어도 해당 로컬 주소에서 서비스가 응답함 |
| 외부 브라우저 접속 실패 | Listen 주소, 방화벽, 라우팅 등 추가 확인 필요 |
| firewalld 중지 후 성공 | 당시 OS 방화벽이 접근 실패에 관여했다는 근거 |

firewalld는 Linux 방화벽 정책을 관리하는 서비스다. Zone은 인터페이스나 소스에 적용할 신뢰 수준과 허용 정책을 묶는 단위다. 방화벽 중지는 교육 환경의 조치였으며 운영에서는 허용할 트래픽만 추가하는 편이 적절하다. 중지한다고 모든 다른 방화벽·보안 정책까지 없어지는 것은 아니다.

```bash {class="copy-code"}
sudo firewall-cmd --state
sudo firewall-cmd --get-active-zones
sudo firewall-cmd --get-default-zone
sudo firewall-cmd --zone=public --list-all
```

public Zone은 아래 예시에서 사용하는 Zone이다. 실제 대상 NIC나 소스가 다른 Zone에 연결되어 있다면 해당 Zone을 확인한다.

```bash
# 대상 Zone이 public이고 HTTP 허용이 승인된 경우
sudo firewall-cmd --zone=public --add-service=http --permanent
sudo firewall-cmd --reload
sudo firewall-cmd --zone=public --query-service=http
```

--permanent는 영구 설정을 수정하며 reload로 런타임 정책에 반영한다. reload 시 영구 설정에 없는 런타임 전용 변경이 사라질 수 있어 기존 정책을 먼저 확인한다. 운영에서는 접근 허용 출발지도 필요한 관리망이나 서비스 범위로 제한한다.

클라우드에서는 Security Group, Network ACL, Route Table 등도 별도로 적용될 수 있다. 이번 로컬 VM 실습에서 AWS 보안그룹을 수정한 것은 아니다.

## 7. HTTP 포트 8001 변경과 SELinux 장애

오후 실습에서는 httpd의 Listen 설정을 80에서 8001로 변경했다. 단순히 브라우저 주소에 포트를 추가하는 것만으로는 충분하지 않았다.

| 순서 | 원본에 남아 있는 실습 기록 |
| --- | --- |
| 1 | httpd.conf의 Listen 80을 Listen 8001로 수정 |
| 2 | systemctl restart httpd 실패 |
| 3 | SELinux 정책 문제로 판단 |
| 4 | SELinux를 Permissive로 완화 후 httpd 재시작 |
| 5 | active (running) 및 외부 브라우저 test page 확인 |
| 6 | 실습 종료 후 httpd stop 및 disable |

원본에는 SELinux 영구 비활성화 설정도 설명되어 있으나 당시 재부팅 후 Disabled 상태까지 확인했다는 독립된 증거는 없다. 재시작 실패의 정확한 AVC 로그나 소켓 오류 원문은 이 기록에서 전수 확인하지 못했다. 따라서 정책 완화 후 성공했다는 관찰을 근거로 원인을 설명한다.

SELinux (Security-Enhanced Linux)는 프로세스와 자원에 보안 문맥을 부여하고 정책에 따라 접근을 제어하는 강제적 접근 제어(MAC, Mandatory Access Control) 체계다. 일반 사용자·그룹의 파일 권한(DAC)과 별개로 프로세스의 파일 접근이나 네트워크 포트 사용을 제한할 수 있다.

| 상태 | 동작 |
| --- | --- |
| Enforcing | 정책 위반 차단 및 감사 기록 |
| Permissive | 정책 위반을 차단하지 않고 감사 기록 |
| Disabled | SELinux 비활성화 |

서비스가 시작되지 않는 상황과 시작은 됐으나 외부에서 접근할 수 없는 상황은 구분해야 한다. 포트 충돌, 설정 문법 오류, SELinux의 포트 타입 제한 모두 시작 실패를 유발할 수 있다.

```bash {class="copy-code"}
sudo apachectl configtest
sudo systemctl status httpd --no-pager
sudo journalctl -u httpd -b --no-pager -n 50
sudo ss -lntp
getenforce
sudo ausearch -m AVC,USER_AVC -ts recent
```

ausearch는 감사 로그와 관련 패키지가 준비되어 있을 때 사용한다. 로그가 없다고 SELinux 정책을 무조건 배제하지 않는다.

### Enforcing을 유지한 포트 변경 예시

원본의 Permissive 전환은 장애 범위를 확인한 교육 실습이었다. 운영에서는 SELinux를 끄기보다 서비스에 필요한 포트 타입을 확인한다. 아래는 RHEL 계열의 정책 수정 예시이며 이날 실제 실행한 결과가 아니다.

```bash
sudo semanage port -l | grep http_port_t
sudo semanage port -l | grep -w 8001
```

semanage가 없다면 Rocky Linux 8의 policycoreutils-python-utils 패키지 제공 여부를 확인한다. TCP 8001이 기존에 다른 타입으로 등록되어 있지 않고 새 매핑이 승인된 경우 다음을 적용할 수 있다.

```bash
sudo semanage port -a -t http_port_t -p tcp 8001
sudo semanage port -l | grep http_port_t
```

이미 다른 타입에 속한 포트라면 단순히 -m으로 바꾸기 전에 해당 타입과 기존 서비스 영향도를 검토한다. 범위 형태의 포트 등록도 확인한다.

httpd.conf의 기존 Listen 설정을 백업하고 충돌하는 추가 Listen 설정이 없는지 점검한 다음 8001로 변경한다. firewalld가 활성 상태이고 실제 적용 Zone이 public이라고 가정하면 승인된 접근 범위에 따라 포트를 추가할 수 있다.

```bash
sudo apachectl configtest
sudo systemctl restart httpd
sudo firewall-cmd --zone=public --add-port=8001/tcp --permanent
sudo firewall-cmd --reload
systemctl is-active httpd
sudo ss -lntp
curl -i http://127.0.0.1:8001/
getenforce
```

외부 클라이언트에서는 예시 주소 http://10.20.8.101:8001/로 확인한다. 성공 기준은 Enforcing 상태에서 서비스가 포트 8001에 Listen하고 허용된 클라이언트에 HTTP 응답을 반환하는 것이다.

> [!WARNING]
> 실패 시 기존 Listen 설정으로 복구하고, 이번 변경에서 추가한 포트 규칙과 SELinux 매핑만 제거한다. 기존 서비스의 규칙까지 삭제하지 않는다. 운영 변경에서는 백업, 유지보수 시간, 기존 연결 영향과 복구 명령을 사전에 준비한다.

| 명령 | 현재 실행 상태 | 부팅 시 자동 시작 |
| --- | --- | --- |
| systemctl start | 시작 | 변경 없음 |
| systemctl stop | 중지 | 변경 없음 |
| systemctl enable | 보통 변경 없음 | 활성화 |
| systemctl disable | 보통 변경 없음 | 비활성화 |
| systemctl enable --now | 시작 | 활성화 |

disable은 의존 관계 등에 의한 모든 시작을 금지하는 명령은 아니다. 원본에서 실습을 마치고 stop과 disable을 실행한 이유는 실행 상태와 다음 부팅 설정을 각각 정리하기 위해서다.

## 8. AWS 네트워크와 서버 접근 경로 복습

![AWS VPC의 관리·서비스·외부 통신 경로](../../images/kt-cloud-bootcamp-20260521/aws-paths.svg)

수업 중에는 다음 날 팀 실습에 사용할 AWS 기본 아키텍처도 복습했다.

| 구성 | 역할 |
| --- | --- |
| Region | AWS 리전, VPC가 속하는 지역 범위 |
| AZ (Availability Zone) | 리전 내 독립된 장애 격리 단위 |
| VPC (Virtual Private Cloud) | 리전 범위 가상 네트워크 |
| Subnet | 하나의 AZ 안에 존재하는 VPC 주소 구간 |
| Bastion Host | 제한된 관리 경로를 통해 Private 서버에 접속하는 중계 서버 |
| NAT Gateway | Private Subnet의 외부 통신에 사용하는 주소 변환 출구 |
| Load Balancer | 클라이언트 요청을 정상 대상 서버에 분산 |

VPC는 하나의 AZ 안에 들어가는 구조가 아니라 리전 범위에서 여러 AZ에 걸쳐 구성된다. Subnet 하나는 한 AZ에만 속한다. Public Subnet은 Internet Gateway로 가는 경로가 있는 서브넷이며, 그 안의 인스턴스가 인터넷과 직접 통신하려면 공인 주소 등 추가 조건이 맞아야 한다.

Private 서버는 Public NAT Gateway와 적절한 Route Table을 이용해 외부로 연결을 시작할 수 있지만, 이를 통해 인터넷에서 임의의 인바운드 연결을 시작하는 것은 아니다. 실제 서비스 요청은 Load Balancer, 관리자 접속은 Bastion 같은 별도의 경로로 분리할 수 있다. 그림은 이론 복습용이며 이날 AWS 인프라를 새로 구축했다는 의미가 아니다.

## 9. Linux 사용자와 그룹

Linux는 사용자 이름과 별도로 숫자 식별자인 UID(User ID), GID(Group ID)를 사용한다. UID 0은 일반적인 root 권한 식별자이며, 서비스용 시스템 계정도 존재한다.

| 정보 | 확인 위치 또는 명령 |
| --- | --- |
| 현재 사용자 및 UID/GID | id, whoami |
| 사용자 계정 | getent passwd, /etc/passwd |
| 그룹 정보 | getent group, /etc/group |
| 암호 해시 및 만료 정보 | 제한된 /etc/shadow |
| Primary Group | id -gn |
| Supplementary Group | id -Gn |

사용자 한 명은 기본 그룹을 가지며 추가 그룹에도 속할 수 있다. 파일 생성 시 기본 그룹이나 상위 디렉토리의 setgid 설정 등에 따라 파일의 소유 그룹이 달라질 수 있다.

원본에서는 useradd와 passwd로 계정을 관리하고 보조 그룹을 추가하는 방법을 학습했다. 원본의 사용자 계정은 설명용 이름으로 치환했으며 비밀번호는 공개하지 않는다. 아래는 별도 테스트 VM에서 새 계정과 그룹을 만들 때의 예시다. 이름이 기존에 존재하지 않는지 먼저 확인한다.

```bash
getent passwd labuser
getent group labops
sudo groupadd labops
sudo useradd -m -s /bin/bash labuser
sudo passwd labuser
sudo usermod -aG labops labuser
id labuser
```

| 명령 | 주의 사항 |
| --- | --- |
| useradd -m | 홈 디렉토리 생성 요청, 기본 동작은 배포판 설정에 따름 |
| useradd -p | 평문 비밀번호가 아닌 암호 해시를 받음; 명령행 노출 주의 |
| usermod -g | 기본 그룹 변경 |
| usermod -G | 보조 그룹 목록을 지정하여 기존 그룹을 잃을 수 있음 |
| usermod -aG | 기존 보조 그룹을 유지하며 추가 |
| userdel -r | 홈 디렉토리 등 삭제 가능, 데이터 보존 검토 필요 |

그룹 변경 후 현재 로그인 세션에는 이전 그룹 목록이 유지될 수 있으므로 다시 로그인해 확인한다. 수업에서 docker 그룹을 예로 들었지만 Docker 소켓에 접근하는 권한은 일반적인 rootful Docker 환경에서 사실상 root 수준이 될 수 있어 단순 편의 권한으로 부여하지 않는다.

## 10. 파일 권한과 소유권 문제

![파일 권한 세 묶음과 적용 대상 결정](../../images/kt-cloud-bootcamp-20260521/permissions.svg)

파일의 위치와 소유자는 다르다. 원본 실습에서는 root가 일반 사용자 홈 안에 test.txt를 만들고 일반 사용자로 전환해 접근했다.

| 권한 | 파일 | 디렉토리 |
| --- | --- | --- |
| r (4) | 내용 읽기 | 이름 목록 읽기 |
| w (2) | 내용 변경 | 항목 생성·삭제·이름 변경에 필요한 권한 |
| x (1) | 실행 | 경로 탐색 및 내부 항목 접근 |

> [!NOTE]
> 디렉토리에서 항목을 생성하거나 삭제하려면 보통 w와 x가 함께 필요하다. 파일 자체의 w 권한이 없어도 부모 디렉토리의 권한에 따라 삭제될 수 있다. sticky bit, ACL, SELinux, 읽기 전용 마운트 등 추가 제한도 고려해야 한다.

```text
-rw-r--r--. 1 root root ... test.txt
```

첫 문자는 파일 종류, 다음 아홉 문자는 소유자·소유 그룹·기타 사용자 권한이다. 끝의 점은 RHEL 계열 ls에서 보안 문맥 표시로 나타날 수 있다.

| 모드 | 소유자 | 그룹 | 기타 |
| --- | --- | --- | --- |
| 644 | rw- | r-- | r-- |
| 755 | rwx | r-x | r-x |
| 600 | rw- | --- | --- |
| 700 | rwx | --- | --- |

기본 Unix 모드 권한에서는 먼저 파일 소유자인지 판단하고, 아니면 해당 그룹에 속하는지 확인한 뒤, 둘 다 아니면 기타 권한을 사용한다. 여러 묶음을 합산해 가장 넓은 권한을 고르는 방식이 아니다.

### 당시 실습 결과

| 단계 | 관찰 내용 |
| --- | --- |
| su로 일반 사용자 전환 | 현재 경로가 /root로 유지되어 ls에서 Permission denied |
| 홈 디렉토리 이동 | 해당 파일의 hello 문구 읽기 성공 |
| 파일에 내용 추가 | root 소유 644 파일이어서 Permission denied |
| chown으로 소유자 변경 | 일반 사용자의 내용 추가 성공 |
| 소유 그룹만 root로 변경 | 소유자와 그룹을 독립적으로 관리할 수 있음을 확인 |

su user와 su - user는 로그인 환경 구성 방식이 다르다. 현재 사용자와 경로를 id, pwd로 확인한다.

아래는 앞 절의 테스트 VM에 labuser가 존재하고 홈 디렉토리에 새 파일명이 사용되지 않았음을 확인한 경우의 재현 예시다. root의 파일을 일반 사용자에게 넘기는 상황을 좁은 범위에서 구성한다.

```bash
# labuser의 홈이 /home/labuser인지 먼저 확인
getent passwd labuser
sudo install -o root -g root -m 0644 /dev/null /home/labuser/permission-demo.txt
printf 'hello\n' | sudo tee /home/labuser/permission-demo.txt
sudo -u labuser cat /home/labuser/permission-demo.txt
sudo -u labuser sh -c 'printf "from labuser\n" >> /home/labuser/permission-demo.txt'
```

마지막 명령은 권한이 기본 예시와 같다면 실패할 것으로 예상한다. 일반 사용자 권한으로 Redirection까지 수행하도록 sh -c를 사용했다.

```bash
sudo chown labuser:labuser /home/labuser/permission-demo.txt
sudo -u labuser sh -c 'printf "from labuser\n" >> /home/labuser/permission-demo.txt'
stat -c '%U %G %a %n' /home/labuser/permission-demo.txt
sudo -u labuser cat /home/labuser/permission-demo.txt
```

labuser라는 사용자 전용 그룹이 생성되었는지도 먼저 확인한다. 실습을 위해 파일 하나의 소유권만 변경한다. chmod 777이나 재귀 chown으로 문제를 덮는 방식은 실제 서비스의 권한 구조를 손상시킬 수 있다.

## 11. sudo와 관리자 권한

sudo는 정책에 따라 다른 사용자 권한으로 명령을 실행하는 도구다. 일반적으로 root 권한으로 필요한 명령만 실행할 때 사용한다.

수업에서는 sudoers에 일반 사용자의 NOPASSWD: ALL 규칙을 추가하고 해당 계정으로 httpd 재시작 및 active 상태 확인에 성공했다. 이 규칙은 사실상 광범위한 관리자 권한을 부여한다. 운영 권장 설정과는 구분해야 한다.

| 항목 | 의미 |
| --- | --- |
| User | 권한을 부여받는 사용자나 그룹 |
| Host | 정책이 적용되는 호스트 |
| Runas | 실행할 대상 사용자 및 그룹 |
| Command | 허용할 명령과 인자 |
| NOPASSWD | 해당 규칙에 대한 sudo 암호 확인 생략 |

sudoers는 문법 오류가 있으면 관리자 접근 자체에 영향을 줄 수 있다. 별도 관리자 세션이나 콘솔을 확보하고 visudo로 검증하며, /etc/sudoers.d 파일을 사용하는 환경에서는 include 설정을 먼저 확인한다.

```bash
sudo -l
sudo visudo -c
sudo systemctl status httpd --no-pager
```

상태 조회를 위해 반드시 root 권한이 필요한 것은 아니다. 서비스 재시작 같은 변경 권한은 실제 담당 역할에 맞춰 제한하고, 실행 파일·설정·스크립트의 쓰기 권한도 함께 검토한다. sudo로 시작한 편집기나 Shell이 다른 명령을 실행할 수 있다는 점도 고려해야 한다.

## 12. SSH 서버 인증과 사용자 인증

![SSH 호스트 키 확인과 사용자 키 인증](../../images/kt-cloud-bootcamp-20260521/ssh-trust.svg)

SSH (Secure Shell)는 원격 시스템에 암호화된 연결을 제공한다. 전날에는 SSH 키 인증을 퀴즈와 개념 위주로 학습했고, 이날은 두 서버 간 키 기반 로그인과 원격 명령 실행을 직접 구성한 기록이 있다.

| 구분 | 서버 인증 | 사용자 인증 |
| --- | --- | --- |
| 확인 주체 | 클라이언트 | 서버 |
| 확인 대상 | 서버 신원 | 로그인 사용자 |
| 대표 파일 | 클라이언트 known_hosts | 서버 authorized_keys |
| 개인키 | 서버 Host Private Key | 사용자 Private Key |
| 목적 | 다른 서버 또는 중간자에 연결되는 위험 방지 | 허용된 사용자에게 접속 제공 |

호스트 키 Fingerprint는 공개키를 해시로 표현한 지문이다. 처음 접속할 때 표시되는 지문을 믿을 수 있는 콘솔이나 관리 시스템의 지문과 비교해야 한다. 서버가 재설치되거나 키가 바뀌었을 때는 변경 원인을 확인한다.

사용자 키 인증에서는 클라이언트가 개인키를 이용해 서명하고 서버는 허용된 공개키로 이를 검증한다. 사용자 개인키가 서버로 전송되는 것은 아니다.

## 13. Key Pair 생성과 원격 접속 실습

원본에서는 server1에서 키 쌍을 만들고 server2의 일반 사용자 authorized_keys에 공개키를 등록했다. 원본의 키 파일명, 계정 경로, IP 대신 아래의 공개용 예시를 사용한다.

| 파일 | 위치 | 권장 접근 제한 |
| --- | --- | --- |
| 사용자 개인키 | server1 | 600 또는 400 |
| 사용자 공개키 | server1, 등록 대상 server2 | 공개키 자체는 비밀 아님 |
| ~/.ssh | 두 서버의 해당 계정 | 700 |
| authorized_keys | server2 | 600 |
| known_hosts | server1 | 소유자만 수정 가능하도록 관리 |
| config | server1 | 600 |

먼저 server1의 일반 사용자 계정에서 기존 키와 충돌하지 않는 파일명을 사용한다.

```bash
mkdir -p ~/.ssh
chmod 700 ~/.ssh
if [ ! -e ~/.ssh/id_lab_0521 ] && [ ! -e ~/.ssh/id_lab_0521.pub ]; then
  ssh-keygen -t ed25519 -f ~/.ssh/id_lab_0521
fi
```

원본에서는 -q와 -N "" 옵션을 이용한 키 생성이 기록되어 있다. -q는 출력 메시지를 줄이고 -N ""는 키에 passphrase를 설정하지 않는 옵션이다. 위 예시는 키를 덮어쓰지 않고 passphrase 사용을 권장한다. 실제 환경에서 허용되는 알고리즘은 배포판과 보안 정책에 따른다.

server2의 대상 계정과 등록 권한이 확보되고 서버 호스트 키를 신뢰 가능한 방법으로 확인한 뒤, server1에서 공개키만 등록한다.

```bash
ssh-copy-id -i ~/.ssh/id_lab_0521.pub labuser@10.20.8.102
ssh -i ~/.ssh/id_lab_0521 -o IdentitiesOnly=yes labuser@10.20.8.102
```

원본에서는 공개키를 authorized_keys에 직접 붙여넣었다. ssh-copy-id는 같은 목적을 위한 재현 예시다. server2에서 ~/.ssh와 authorized_keys의 소유권 및 권한을 점검한다. 기존 authorized_keys를 덮어쓰지 않는다.

접속에 성공하면 프롬프트의 호스트명이 바뀔 수 있다. 실제 접속 대상은 hostname과 id로 확인한다. 원본에는 server1에서 server2로 접속한 프롬프트 변화와 종료 기록이 남아 있다.

## 14. known_hosts와 SSH Config

원본 실습에서는 known_hosts를 초기화하고 ssh-keyscan으로 호스트 키를 수집했다. 이 방법은 새 연결의 수동 입력을 줄이는 개념을 설명하지만, 기존 신뢰 정보를 지우거나 수집한 키를 검증 없이 등록하면 중간자 공격에 취약할 수 있다.

server2의 신뢰할 수 있는 콘솔에서 사용 중인 호스트 키의 지문을 확인한다. 다음은 Ed25519 호스트 키가 있는 경우의 예시다.

```bash
sudo ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
```

server1에서는 수집한 키를 곧바로 기존 known_hosts에 추가하지 않고 별도 임시 파일에서 확인한다.

```bash
candidate=$(mktemp)
ssh-keyscan -T 5 -t ed25519 10.20.8.102 > "$candidate"
ssh-keygen -lf "$candidate"
ssh-keygen -F 10.20.8.102 -f ~/.ssh/known_hosts
```

콘솔에서 확보한 지문과 수집한 지문이 일치하는지 비교한다. 기존 등록 키가 다르면 변경 원인을 조사한 후 승인된 절차로 해당 호스트 항목만 수정한다. 기존 기록이 없고 키가 검증된 경우에만 필요한 줄을 추가하고 임시 파일을 정리한다. StrictHostKeyChecking을 무조건 no로 바꾸지 않는다.

### SSH 접속 옵션을 파일에 저장

원본에서는 IP에 대한 User와 IdentityFile을 ~/.ssh/config에 작성했다. 아래는 별칭을 추가하고 사용자와 서버 신원 확인 옵션을 명시한 공개용 예시다. 기존 설정을 보존하고 동일 Host 항목이 있는지 먼저 확인한다.

```sshconfig
Host lab-server2
    HostName 10.20.8.102
    User labuser
    IdentityFile ~/.ssh/id_lab_0521
    IdentitiesOnly yes
    StrictHostKeyChecking yes
```

```bash
chmod 600 ~/.ssh/config
ssh -G lab-server2 | grep -E '^(hostname|user|identityfile|stricthostkeychecking) '
ssh lab-server2 hostname
```

ssh -G는 설정을 평가해서 표시하는 명령이며 접속 성공을 검증하지 않는다. 원본에서는 config 적용 전과 후에 hostname 명령이 원격 서버에서 실행되어 server2가 출력되었다. 위 별칭과 개인키 파일명은 재현용이며 같은 이름으로 실습을 다시 수행한 것은 아니다.

## 15. SSH에서 Ansible로

SSH는 원격 Shell을 열지 않고도 원격 명령을 실행할 수 있다. 서버 100대에 패키지를 설치하는 퀴즈를 통해 Bash 반복문과 Ansible의 차이를 공부했다. 이날 Ansible Playbook으로 실제 100대를 구성했다는 기록은 없다.

```bash
# 사전에 SSH 설정과 서버 신원을 검증한 테스트 호스트 목록 예시
for host in lab-server1 lab-server2; do
    if ssh -o BatchMode=yes -o ConnectTimeout=5 "$host" hostname; then
        printf '%s: OK\n' "$host"
    else
        printf '%s: FAILED\n' "$host" >&2
    fi
done
```

BatchMode는 사용자 입력 요청을 줄이는 설정이다. 인증 가능한 키 또는 승인된 SSH Agent가 준비되어 있어야 한다. 실패한 서버를 개별적으로 기록하며, 위 스크립트는 상태를 변경하지 않는 조회 예시다.

Ansible은 Inventory로 관리 대상을 정의하고 Module로 원하는 상태를 적용하는 자동화 도구다. Linux 관리에는 SSH가 흔히 사용되며 환경에 따라 다른 연결 방식도 사용할 수 있다.

```yaml
- name: Ensure HTTP server package is installed
  hosts: lab_web
  become: true
  tasks:
    - name: Install httpd if needed
      ansible.builtin.package:
        name: httpd
        state: present
```

위 코드는 실제 실행하지 않은 개념 예시다. Inventory의 lab_web과 권한 상승 정책이 구성되어 있어야 한다. 멱등성(Idempotency)은 같은 목표 상태를 반복 적용해도 추가 변경이 필요하지 않도록 설계하는 성질이다. 모든 Ansible 작업이 자동으로 멱등적인 것은 아니며, 특히 임의 Shell 명령의 반복 실행은 별도 검토가 필요하다.

## 16. 운영 장애 점검 흐름

| 증상 | 우선 확인 | 추가 확인 |
| --- | --- | --- |
| command not found | type, command -v, PATH | 실행 파일 위치, 권한, 캐시 |
| 부팅 목표 불일치 | systemctl get-default | 활성 Target, journalctl -b |
| Mount 실패 | lsblk -f, findmnt | 미디어 상태, 파일시스템, 사용 중인 프로세스 |
| httpd 시작 실패 | apachectl configtest, journalctl -u httpd | 포트 충돌, SELinux AVC |
| 내부 HTTP 성공 / 외부 실패 | ss -lntp, 대상 IP·포트 | Zone, 라우팅, SG, NACL |
| 파일 수정 실패 | id, stat, namei -l | ACL, SELinux, 마운트 상태 |
| sudo 실패 | sudo -l | 정책·인자·권한·감사 로그 |
| SSH 접속 실패 | 네트워크, sshd, ssh -v | 호스트 키, 사용자 키, 파일 권한, 서버 로그 |

SSH 장애 시 기존 관리자 세션을 유지하고 새 세션으로 검증한다. 호스트 키 경고와 사용자 인증 실패는 서로 다른 문제다. 디버그 로그를 공개할 때 사용자명, 내부 주소, 키 경로 등 불필요한 정보는 제거한다.

이날 실습의 핵심은 같은 접속 실패라도 서비스 시작 단계의 문제인지, 네트워크 접근 제어인지, 사용자 권한인지에 따라 조치가 달라진다는 점이다. 이후 서버 자동화를 하더라도 이 구분이 먼저 되어 있어야 한다.

## 참고 자료

- [GNU Bash Reference Manual](https://www.gnu.org/software/bash/manual/bash.html)
- [systemctl(1) Manual](https://www.freedesktop.org/software/systemd/man/latest/systemctl.html)
- [RHEL 8 - Using SELinux](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/8/html-single/using_selinux/index)
- [Apache HTTP Server - Binding to Addresses and Ports](https://httpd.apache.org/docs/2.4/bind.html)
- [Amazon VPC basics](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-subnet-basics.html)
- [OpenSSH ssh-keyscan(1)](https://man.openbsd.org/ssh-keyscan.1)
- [OpenSSH ssh_config(5)](https://man.openbsd.org/ssh_config.5)
- [Ansible package module](https://docs.ansible.com/ansible/latest/collections/ansible/builtin/package_module.html)
