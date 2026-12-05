---
title: "05.22 - Linux 복습 및 AWS Bastion, NAT Gateway, Classic Load Balancer 팀 실습"
date: 2026-12-03
draft: false
record_period: "학습일 2026.05.22"
description: "Linux 권한·Shell·inode와 링크·SSH·Static IP 복습, AWS Public/Private Subnet과 Bastion·NAT Gateway·CLB 기반 웹서비스 팀 실습 및 개인 담당 CLB 검증."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 2주차"]
record_type: "daily"
study_date: "2026-05-22"
tags: ["KT Cloud Bootcamp", "Linux", "SSH", "AWS", "VPC", "Network", "NAT", "Load Balancer", "Security"]
---

둘째 주 마지막 날에는 오전에 Linux 서버의 권한, 파일, SSH와 네트워크 설정을 복습했다. 오후에는 팀별로 AWS에 VPC를 만들고 외부 웹 요청, 관리자 접속, 서버의 인터넷 통신을 각각 다른 경로로 처리하는 구조를 구성했다.

전날에는 서버 내부에서 Apache와 방화벽을 설정했다면, 이날은 공인 IP가 없는 웹 서버 두 대를 클라우드 네트워크 안에 배치하고 Load Balancer를 통해 접근하도록 구성했다. 나는 팀에서 Classic Load Balancer(CLB) 설정과 접속 검증을 담당했다.

아래 IP 대역과 계정·리소스 이름은 공개용 예시로 치환했다. 실습 당시의 기록과 재현용 명령어, 추가 운영 고려 사항은 구분했다.

[부트캠프 2주차 학습기록](../kt-cloud-bootcamp-week-02/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. sudo와 wheel 그룹

Linux는 여러 사용자와 프로세스가 하나의 시스템을 공유한다. 일반 사용자로 접속하더라도 서비스 설정이나 패키지 설치처럼 관리자 권한이 필요한 일이 생긴다. sudo는 정책에 따라 다른 사용자 권한으로 명령을 실행하도록 허용하는 도구다.

Red Hat 계열에서 wheel 그룹은 관리자 권한과 자주 연결된다. 다만 wheel에 속했다는 사실만으로 sudo 사용 여부와 암호 요구 여부가 모두 결정되는 것은 아니다. sudoers의 실제 정책에 따라 달라진다.

| sudoers 항목 | 의미 |
| --- | --- |
| %wheel | wheel 그룹에 적용되는 규칙 |
| 첫 번째 ALL | 해당 권한을 사용할 수 있는 호스트 범위 |
| (ALL) | 명령을 실행할 대상 사용자 범위 |
| PASSWD | 해당 명령에 대한 암호 인증 필요 |
| NOPASSWD | 해당 규칙의 암호 인증 생략 |
| 마지막 ALL | 허용할 명령의 범위 |

수업에서는 wheel 그룹 규칙과 일반 사용자에 대한 NOPASSWD 규칙이 함께 있으면 어떤 규칙이 적용되는지 질문했다. 동일 명령에 여러 규칙이 일치할 때 sudoers에서는 일반적으로 마지막 일치 규칙이 적용된다. 단순히 사용자 개인 규칙이 그룹 규칙보다 언제나 우선한다고 생각하면 안 된다. Include 파일과 실제 읽기 순서, 명령별 태그도 확인해야 한다.

```bash
id
groups
sudo -l
sudo visudo -c
```

sudoers를 변경할 때는 별도의 관리자 접속 경로를 확보하고 visudo를 사용한다. NOPASSWD: ALL과 같이 모든 명령을 무조건 허용하는 정책은 교육 환경의 편의와 운영 환경의 권한 설계를 구분해야 한다. 인증 캐시 때문에 일시적으로 암호를 묻지 않는 상황도 정책에 의한 암호 생략과 다르다.

## 2. Shell 환경과 표준 입출력

Bash는 사용자 명령을 해석하는 Shell이다. 로그인 환경, 현재 사용자 및 작업 경로, 명령어 검색 경로는 스크립트의 실행 결과에도 영향을 준다.

| 환경변수 | 역할 |
| --- | --- |
| USER | 사용자 이름을 담는 환경변수 |
| HOME | 홈 디렉토리 경로 |
| SHELL | 일반적으로 로그인 Shell 경로 |
| PATH | 외부 명령 검색 경로 |
| PWD | 현재 작업 디렉토리 |

USER와 SHELL은 변경 가능한 환경변수다. 현재 유효 사용자나 실행 중인 프로세스를 엄밀히 확인해야 한다면 id와 ps 등을 함께 사용한다. Bash의 ~/.bashrc는 대화형 비로그인 Shell에서 읽히며, 로그인 Shell은 ~/.bash_profile 등에서 이를 불러오는 방식이 흔하다. 모든 Shell이 무조건 같은 파일을 읽는 것은 아니다.

```bash
id -un
printf 'HOME=%s\nPATH=%s\n' "$HOME" "$PATH"
ps -p "$$" -o comm=
type -a ls
```

부모 Shell의 변수를 자식 프로세스에 전달하려면 export가 필요할 수 있다. source 또는 점(.) 명령은 파일의 명령을 현재 Shell에서 실행한다. 신뢰할 수 없는 설정 파일을 source하지 않는다.

### 파일 디스크립터와 Redirection

File Descriptor(파일 디스크립터)는 프로세스가 열린 파일이나 입출력 대상을 참조하는 번호다. 표준 입력은 0, 표준 출력은 1, 표준 오류는 2다. 대화형 터미널에서는 흔히 키보드 입력과 터미널 출력에 연결되지만 파일·파이프·소켓 등 다른 대상으로 바뀔 수 있다.

| 기호 | 기능 |
| --- | --- |
| > | 표준 출력의 대상 파일 생성 또는 내용 덮어쓰기 |
| >> | 표준 출력의 기존 파일 끝에 추가 |
| 2> | 표준 오류를 파일로 전달 |
| 2>&1 | 현재 표준 출력의 대상을 표준 오류에도 연결 |
| 파이프(수직선) | 앞 프로세스의 표준 출력을 다음 프로세스의 표준 입력에 연결 |

다음은 일반 사용자로 새 임시 디렉토리에서 확인하는 예시다.

```bash
work=$(mktemp -d)
cd "$work" || exit 1
printf 'hello\n' > output.txt
printf 'world\n' >> output.txt
ls output.txt missing.txt > stdout.log 2> stderr.log
cat stdout.log
cat stderr.log
```

ls의 종료 상태는 존재하지 않는 파일 때문에 0이 아닐 수 있다. Redirection은 출력 저장 위치를 변경할 뿐 명령을 성공으로 바꾸지는 않는다. 순서도 중요하다. command > all.log 2>&1은 둘 다 파일로 보내지만, command 2>&1 > all.log는 오류가 기존 출력 대상으로 남을 수 있다.

```bash
getent passwd root | awk -F ':' '{print $1, $6}'
account_home=$(getent passwd root | awk -F ':' '{print $6}')
printf '%s\n' "$account_home"
```

명령 치환은 표준 출력을 문자열로 받아 끝의 개행을 제거한다. 변수를 사용할 때는 의도치 않은 단어 분리와 파일명 확장을 막기 위해 큰따옴표를 사용하는 것이 기본이다.

## 3. Here Document

Here Document(히어 도큐먼트)는 여러 줄의 텍스트를 한 명령에 입력으로 전달하는 방식이다. 설정 파일의 예시를 만들거나 스크립트에 입력을 제공할 때 사용할 수 있다.

```bash
cat <<'EOF' > example.conf
name=web1
path=$HOME
EOF
cat <<'EOF' >> example.conf
mode=demo
EOF
cat example.conf
```

종료 구분자를 따옴표로 감싸면 본문의 변수나 명령 치환이 확장되지 않는다. 반대로 인용하지 않은 구분자를 쓰면 Shell 확장이 발생할 수 있다. EOF는 관례적인 구분자 이름일 뿐 고정된 키워드가 아니다.

위 예제는 임시 디렉토리에서 생성한 파일을 대상으로 한다. sudo cat으로 명령만 관리자 권한을 부여해도 Redirection은 현재 Shell 권한으로 실행된다. 보호된 파일을 변경하려면 sudoedit 또는 적절한 권한과 백업을 갖춘 별도 절차를 사용한다.

## 4. inode, Hard Link, Symbolic Link

![파일 이름과 inode, 심볼릭 링크의 참조 관계](../../images/kt-cloud-bootcamp-20260522/inode-links.svg)

inode(아이노드)는 파일시스템에서 파일의 소유자, 권한, 크기, 데이터 참조 및 링크 수 등 메타데이터를 관리하는 구조다. 일반적인 Unix 계열 파일시스템에서 디렉토리 엔트리는 파일 이름과 inode 번호를 연결한다.

| 구분 | Hard Link | Symbolic Link |
| --- | --- | --- |
| 참조 | 같은 파일의 inode | 다른 경로를 저장하는 별도 파일 |
| inode | 동일 | 별도 |
| 파일시스템 경계 | 일반적으로 넘을 수 없음 | 다른 파일시스템 참조 가능 |
| 디렉토리 대상 | 일반 사용자 생성 제한 | 가능 |
| 기존 이름 이동·삭제 | 남은 링크로 접근 가능 | 참조 경로가 사라지면 끊어짐 |

원본에서는 basefile과 hardlink를 만들고 softlink를 basefile의 상대 경로로 연결했다. 이후 basefile을 상위 디렉토리로 이동하자 hardlink는 읽을 수 있었지만 softlink는 읽을 수 없었다.

다음은 별도의 임시 디렉토리를 만들어 같은 원리를 재현하는 예시다.

```bash
link_lab=$(mktemp -d)
mkdir "$link_lab/before" "$link_lab/after"
cd "$link_lab/before" || exit 1
printf 'original file\n' > basefile
ln basefile hardlink
ln -s basefile softlink
ls -li
stat basefile hardlink softlink
```

예상 결과에서 basefile과 hardlink의 inode 번호는 같고 링크 수는 2다. softlink의 inode는 다르며 저장된 경로는 basefile이다. 실제 inode 번호는 실행 환경마다 다르다.

```bash
mv basefile ../after/
cat hardlink
cat softlink
readlink softlink
ls -li
```

| 항목 | 원본 이름 이동 후 |
| --- | --- |
| hardlink | 기존 데이터 읽기 성공 |
| softlink | No such file or directory |
| 이동한 basefile | 새 위치에서 여전히 접근 가능 |

위 결과는 당시 학습노트에 남아 있는 관찰과 같은 형태다. 여기에서 이동은 같은 파일시스템 내 이름 변경을 가정한다. 다른 파일시스템으로 mv하면 복사와 삭제가 발생할 수 있어 inode 공유가 유지되지 않는다.

파일의 마지막 Hard Link가 사라지더라도 프로세스가 파일을 열고 있다면 데이터가 바로 해제되지 않을 수 있다. 삭제된 로그 파일을 프로세스가 계속 사용해 디스크 공간이 줄지 않는 장애도 이 원리와 연결된다. 심볼릭 링크의 상대 경로는 현재 Shell의 작업 디렉토리가 아니라 링크 자체가 있는 디렉토리를 기준으로 해석된다.

## 5. SSH의 암호화와 인증 순서

![SSH 연결의 키 교환, 호스트 인증, 사용자 인증](../../images/kt-cloud-bootcamp-20260522/ssh-transport.svg)

SSH(Secure Shell)는 암호화된 원격 접속 프로토콜이다. 전날에는 known_hosts와 authorized_keys를 구분했고, 이날은 서버 설정과 사용자 인증 방식, 세션 통신을 더 자세히 살펴봤다.

SSH에서 공개키 인증과 실제 통신 암호화는 서로 다른 기능이다. 현대 SSH-2의 흐름은 다음과 같다.

| 단계 | 주요 동작 |
| --- | --- |
| TCP 연결 및 버전 교환 | SSH 서버에 연결하고 프로토콜 정보 교환 |
| 알고리즘 협상·키 교환 | 통신에 필요한 공유 비밀과 키를 양쪽에서 유도 |
| 서버 인증 | 키 교환 과정의 서버 서명을 검증하고 신뢰할 수 있는 호스트 키인지 확인 |
| 암호화된 전송 계층 | 협상한 대칭 암호 등의 보호가 적용됨 |
| 사용자 인증 | 비밀번호·공개키 등 허용된 방법으로 사용자 확인 |
| 연결 프로토콜·채널 | Shell·원격 명령·파일 전송·포워딩 등 사용 |

키 교환과 서버 인증은 초기 전송 계층 수립 과정에서 서로 연결되어 있다. 사용자 인증이 끝난 후 처음으로 통신 암호화가 시작되는 것이 아니다. 사용자 인증 메시지도 이미 수립한 보호된 전송 계층을 사용한다.

원본의 난수 암호화·복호화 그림은 개인키 소유 여부를 증명한다는 개념을 설명하기 위한 것으로 이해할 수 있다. 실제 SSH-2 publickey 사용자 인증은 RFC 4252의 서명 방식으로 설명하는 것이 정확하다. 클라이언트는 개인키로 세션 식별자와 인증 요청 데이터에 서명하고 서버는 공개키로 검증한다. 개인키를 전송하지 않는다.

| 파일 | 저장 위치 | 역할 |
| --- | --- | --- |
| known_hosts | SSH 클라이언트 | 서버 호스트 키 신뢰 정보 |
| authorized_keys | 접속 대상 계정의 서버 | 허용된 사용자 공개키 |
| /etc/ssh/ssh_host_* | 서버 | 서버 자체의 호스트 키 |
| ~/.ssh/config | 클라이언트 사용자 | 접속 대상·사용자·키·옵션 |
| /etc/ssh/sshd_config | 서버 | SSH 데몬의 접속·인증 정책 |

SSH 연결에서 호스트 키는 서버의 신원을 확인하며, 사용자 키는 해당 계정으로 로그인할 권한을 증명한다. 두 키를 혼동하면 인증 오류를 분석하기 어렵다.

## 6. SSH root 접속 실습과 운영 설정

원본 실습에서는 server1의 root 계정에서 키 쌍을 만든 후 server2의 root 계정에 공개키를 등록했다. 클라이언트에 User root, IdentityFile, 호스트 키 확인 생략 설정을 지정했고, 짧은 SSH 명령으로 접속한 뒤 hostname 실행 결과가 server2로 돌아오는 것을 확인했다. known_hosts에 호스트 키가 자동 등록된 기록도 있다.

이는 인증 설정에 따라 접속 방식이 달라지는 것을 이해하기 위한 격리 실습이었다. 운영 서버에 그대로 적용할 설정은 아니다.

| 설정 | 역할 및 운영 고려 |
| --- | --- |
| PermitRootLogin | root 직접 로그인 정책. 일반 관리자 계정과 sudo 사용을 우선 검토 |
| PubkeyAuthentication | 공개키 인증 허용 여부 |
| PasswordAuthentication | 비밀번호 인증 허용 여부 |
| KbdInteractiveAuthentication | 키보드 대화형 인증 여부. 다중 인증(MFA) 및 PAM 정책과 함께 검토 |
| AuthorizedKeysFile | 허용할 공개키 파일 위치 |
| StrictHostKeyChecking | 클라이언트의 호스트 키 신뢰 정책 |
| Host * | 모든 호스트에 적용 가능한 클라이언트 패턴. 광범위한 위험 옵션 지양 |

일반 운영 환경에서는 SSH 호스트 키를 신뢰할 수 있는 콘솔이나 승인된 관리 시스템에서 확인하고 일반 사용자 키 인증을 먼저 검증한다. root 직접 접속과 비밀번호 인증을 제한하기 전에 대체 접속 경로를 확보해야 한다. Protocol 2는 과거 설정 예시에서 볼 수 있지만 현대 OpenSSH는 SSH-2만 지원하므로 불필요한 구형 설정을 무작정 추가하지 않는다.

```bash
# 서버에서 설정 문법 및 유효 설정 확인
sudo sshd -t
sudo sshd -T | grep -E '^(permitrootlogin|pubkeyauthentication|passwordauthentication|kbdinteractiveauthentication|authorizedkeysfile) '
systemctl status sshd --no-pager
```

> [!WARNING]
> Match 조건이 있는 설정은 접속 조건에 맞는 유효 설정을 별도로 확인한다. 설정을 변경할 때는 기존 세션과 콘솔을 유지하고 백업 → 문법 검사 → reload → 새 세션의 로그인 및 sudo 확인 순서로 검증한다.

```bash
# 실제 변경 사항 검증과 승인이 끝난 경우에만
sudo sshd -t && sudo systemctl reload sshd
```

이 명령은 설정 변경이 승인된 서버의 예시다. 실습의 root 로그인 성공을 운영 보안 설정의 성공으로 해석하지 않는다.

## 7. Hostname과 Static IP

![NetworkManager의 저장 프로필과 활성 네트워크 상태](../../images/kt-cloud-bootcamp-20260522/network-profile.svg)

서버를 여러 대 관리할 때는 현재 접속한 서버의 이름과 실제 IP를 확인할 수 있어야 한다. 실습에서는 hostnamectl로 server1의 이름을 변경하고 다시 원래 이름으로 복원했다. 새 Shell에서 프롬프트가 바뀐 것도 확인했다.

```bash {class="copy-code"}
hostnamectl status
hostname
cat /etc/hostname
ip -br address
ip route
```

Static IP(스태틱 IP)는 관리자가 주소를 고정하여 설정하는 방식이다. DHCP(Dynamic Host Configuration Protocol)는 서버가 주소와 네트워크 옵션을 자동으로 받도록 하는 프로토콜이다. 주소를 직접 설정할 때는 기존 IP와 충돌하지 않는지, 서브넷·게이트웨이·DNS가 올바른지 확인한다.

Rocky Linux 8 실습에서는 NetworkManager와 /etc/sysconfig/network-scripts/ifcfg-ens160을 사용했다. 설정 형식은 배포판 버전과 NetworkManager 플러그인에 따라 다를 수 있다. Ubuntu에서 사용하는 Netplan 예시와 그대로 혼용하지 않는다.

| ifcfg 항목 | 의미 |
| --- | --- |
| DEVICE | 연결에 사용할 인터페이스 |
| NAME | 연결 프로필 이름 |
| BOOTPROTO=none | DHCP 주소 자동 설정 대신 수동 설정을 사용하는 예 |
| ONBOOT=yes | 부팅 시 자동 연결에 관련된 설정 |
| IPADDR | IPv4 주소 |
| PREFIX | 네트워크 Prefix 길이 |
| GATEWAY | 기본 게이트웨이 주소 |
| DNS1 | 기본 DNS 서버 |
| DEFROUTE=yes | 기본 경로 사용 설정 |

원본에서는 IP의 마지막 옥텟을 101에서 111로 변경하고 설정 파일 수정 후 연결 재적용 또는 재부팅을 거쳐 변경된 주소를 확인했다. 정확히 어떤 단계에서 반영됐는지는 원본 서술만으로 확정하지 않았다.

다음은 콘솔에서 조회하는 명령이다.

```bash {class="copy-code"}
nmcli device status
nmcli connection show
nmcli connection show --active
nmcli device show ens160
ip -4 addr show dev ens160
ip -4 route
```

Device는 실제 또는 가상 네트워크 인터페이스이며 Connection은 IP·DNS·자동 연결 등의 저장된 설정 프로필이다. 둘의 이름이 반드시 같지는 않다. virbr0는 가상 브리지일 수 있으므로 실제 외부 연결용 NIC와 구분한다.

### 변경 예시와 복구

> [!WARNING]
> 아래 주소는 공개용 VM 실습 예시다. 현재 프로필 이름, 기존 주소·게이트웨이·DNS와 백업을 확인하고, 승인된 고립 VM의 콘솔에서만 적용한다. 원격 접속 중에는 해당 인터페이스를 내리는 작업으로 세션이 끊길 수 있다.

```bash
# 예시 프로필 이름: lab-ethernet
sudo nmcli connection modify lab-ethernet \
  ipv4.method manual \
  ipv4.addresses 10.20.8.111/24 \
  ipv4.gateway 10.20.8.2 \
  ipv4.dns 8.8.8.8
sudo nmcli connection up lab-ethernet
ip -4 addr show dev ens160
ip -4 route
getent hosts example.com
```

직접 ifcfg를 수정했다면 nmcli connection reload로 저장된 프로필을 다시 읽을 수 있다. reload만으로 실행 중인 연결의 모든 설정이 적용되는 것은 아니므로 필요에 따라 재활성화한다. nmcli로 직접 수정한 예제에는 별도 reload가 일반적으로 필요하지 않다.

검증은 저장된 값 → 활성 주소 → 기본 경로 → 목적지 연결 → DNS 조회 순으로 나누어 수행한다. 변경에 실패하면 콘솔에서 기록한 기존 프로필 값으로 복원하고 기존 주소의 새 SSH 접속이 가능한지 확인한다.

## 8. AWS 팀 실습: 전체 아키텍처

![AWS VPC의 네 개 서브넷과 서비스 구성](../../images/kt-cloud-bootcamp-20260522/aws-topology.svg)

오후에는 Mumbai 리전(ap-south-1)에서 팀별 AWS 웹서비스 환경을 구성했다. VPC(Virtual Private Cloud)는 리전 범위의 논리적인 가상 네트워크이며, 하나의 서브넷은 한 Availability Zone(AZ, 가용 영역)에 속한다.

구성은 Public Subnet 2개, Private Subnet 2개와 Bastion 1대, NAT Gateway 1개, 웹 서버 2대, 인터넷 연결형 Classic Load Balancer 1개다. 데이터베이스 계층을 구축한 것은 아니다. 웹 서비스의 공개·비공개 네트워크를 구분하는 실습으로 보는 것이 정확하다. 실제 AZ 이름·리소스 ID·공인 주소는 공개하지 않는다. 도식의 서브넷 배치는 역할을 중심으로 표현한 것이며 원본 AZ 매핑을 재현한 것은 아니다.

| 리소스 | 위치 또는 연결 범위 | 역할 |
| --- | --- | --- |
| VPC | Mumbai 리전 | 네트워크 경계 |
| Internet Gateway (IGW) | VPC에 연결 | 인터넷 연결 경로 |
| Bastion Host | Public Subnet 1 | 관리용 SSH 중계 |
| Public NAT Gateway + EIP | Public Subnet 2 | Private 서버 인터넷 outbound |
| CLB | Public Subnet 연결 | 외부 HTTP 요청 분산 |
| Web1, Web2 | 각각 Private Subnet 1, 2 | Apache 웹 응답, 공인 IP 없음 |

CLB는 개별 EC2 인스턴스가 아닌 AWS 관리형 로드밸런싱 서비스다. 활성 AZ의 적절한 Public Subnet을 선택해 연결하며 자체적으로 백엔드 서버에 트래픽을 전달한다.

### 역할 분담

| 담당 | 주요 구성 및 확인 |
| --- | --- |
| 팀원 1 | VPC, 서브넷, IGW, Public Route Table |
| 팀원 2 | EIP, NAT Gateway, Private Route Table |
| 팀원 3 | Bastion, EC2 웹 서버, SSH, Apache |
| 나 | Internet-facing CLB, HTTP Listener, Web1/Web2 등록, Health Check, DNS 접속 확인 |

VPC와 EC2 전체 구성은 팀 결과다. 내가 직접 담당한 범위는 CLB 구성 및 검증이다. 다른 구성원 작업도 전체 통신 구조를 이해하기 위해 함께 정리했다.

## 9. CIDR와 서브넷 설계

CIDR(Classless Inter-Domain Routing)는 IP 주소의 네트워크 범위를 Prefix 길이로 표현하는 방식이다. 실습에서는 /24 VPC를 /26 네 개로 분할했다. 공개용 VPC 대역은 10.40.0.0/24로 치환했다.

| 구분 | 예시 CIDR | 전체 IPv4 주소 | AWS 할당 가능 주소 |
| --- | --- | ---: | ---: |
| Public 1 | 10.40.0.0/26 | 64 | 59 |
| Public 2 | 10.40.0.64/26 | 64 | 59 |
| Private 1 | 10.40.0.128/26 | 64 | 59 |
| Private 2 | 10.40.0.192/26 | 64 | 59 |
| 합계 | 10.40.0.0/24 | 256 | 236 |

/26에서는 호스트 비트가 6개이므로 64개의 주소가 있다. 일반 IPv4 서브넷의 네트워크·브로드캐스트 주소를 뺀 62개와 AWS VPC에서 리소스에 할당할 수 있는 주소 59개를 구분해야 한다. 일반적인 AWS 제공 IPv4 서브넷은 처음 네 개와 마지막 한 개를 예약한다.

예를 들어 Public 1의 10.40.0.0/26은 .0부터 .63까지다. .0, .1, .2, .3, .63을 제외한 .4부터 .62가 할당 가능 범위다. 전체 할당 가능 주소 236개에는 로드밸런서와 NAT Gateway 등 AWS 리소스가 사용하는 사설 주소도 포함되므로 EC2 236대를 무조건 만들 수 있다는 의미는 아니다.

Public Subnet의 이름 자체는 네트워크 도달성을 결정하지 않는다. Route Table에 IGW로 향하는 적절한 경로가 있어야 하고, 직접 인터넷 통신할 인스턴스에는 공인 주소 및 보안 규칙 등이 필요하다.

## 10. Internet Gateway와 Route Table

![관리 접속, 서비스 접속, 외부 통신의 세 가지 경로](../../images/kt-cloud-bootcamp-20260522/traffic-paths.svg)

Route Table은 목적지 주소에 따라 트래픽을 어느 대상으로 전달할지 결정한다. IGW는 VPC와 인터넷 간의 연결에 사용한다. 실습에서 Public Subnet과 Private Subnet의 기본 경로는 서로 달랐다.

| Route Table | Destination | Target |
| --- | --- | --- |
| Public | 10.40.0.0/24 | local |
| Public | 0.0.0.0/0 | IGW |
| Private | 10.40.0.0/24 | local |
| Private | 0.0.0.0/0 | Public NAT Gateway |

VPC 내부 목적지에는 더 구체적인 local 경로가 적용되고, 별도 구체 경로가 없는 외부 목적지에는 기본 경로가 사용된다. 라우팅은 경로를 선택하는 기능이다. Route Table에 경로가 있다고 해서 모든 보안 정책이 자동으로 허용되는 것은 아니다.

| 통신 목적 | 요청 경로 |
| --- | --- |
| 외부 웹서비스 이용 | 인터넷 → CLB → Web1 또는 Web2 |
| 내부 서버 관리 | 관리자 PC → Bastion → Web1 또는 Web2 |
| Private 서버 외부 연결 | Web 서버 → NAT Gateway → IGW → 인터넷 |

웹 응답과 SSH 응답은 각각 해당 연결의 응답 경로를 사용한다. NAT Gateway는 CLB 요청이 백엔드로 전달되는 데 필수인 장치가 아니다. 패키지 설치처럼 웹 서버 자신이 인터넷에 연결을 시작할 때 사용한다.

## 11. Bastion과 ProxyJump

Bastion(배스천)은 내부 관리 대상에 접근하기 위한 통제된 중계 서버다. 실습에서는 공인 IP를 가진 Bastion을 Public Subnet에, 공인 IP가 없는 Web1/Web2를 Private Subnet에 배치했다.

> [!WARNING]
> 관리자 PC의 개인키를 Bastion으로 복사하면 Bastion 침해 시 내부 접속 키까지 노출될 위험이 있다. OpenSSH의 ProxyJump를 사용하면 중계 서버를 경유하되 대상 서버 인증을 로컬 SSH 클라이언트에서 수행할 수 있다.

다음은 로컬 관리 PC의 ~/.ssh/config 예시다. 주소·키 경로는 실제 승인된 환경에 맞게 설정하고 양쪽 서버 호스트 키를 별도로 검증한다. bastion.example.invalid는 실제 연결되지 않는 설명용 이름이다.

```sshconfig
Host lab-bastion
    HostName bastion.example.invalid
    User ec2-user
    IdentityFile ~/.ssh/lab-bastion-key
    IdentitiesOnly yes
    StrictHostKeyChecking yes

Host lab-web1
    HostName 10.40.0.140
    User ec2-user
    IdentityFile ~/.ssh/lab-web-key
    ProxyJump lab-bastion
    IdentitiesOnly yes
    StrictHostKeyChecking yes

Host lab-web2
    HostName 10.40.0.204
    User ec2-user
    IdentityFile ~/.ssh/lab-web-key
    ProxyJump lab-bastion
    IdentitiesOnly yes
    StrictHostKeyChecking yes
```

```bash
# 실제 환경으로 설정한 후 관리 PC에서 실행
ssh -G lab-web1
ssh lab-bastion hostname
ssh lab-web1 hostname
ssh lab-web2 hostname
```

ssh -G는 접속하지 않고 클라이언트 설정을 평가한다. 실제 ProxyJump 연결에서 Bastion은 대상에 TCP 연결을 중계하며, 로컬 클라이언트가 대상 서버와 별도의 SSH 연결을 수립한다. 대상 개인키를 중계 서버에 저장하거나 Agent Forwarding을 항상 활성화할 필요가 없다.

원본에는 MobaXterm에서 Bastion 및 Web1/Web2 접속을 확인한 기록이 있다. 팀이 구축한 관리 경로의 검증으로 기록하며 내가 모든 EC2 접속 설정을 직접 구성했다고 주장하지 않는다. 운영에서는 관리 IP 제한, 키 관리와 접근 로그, VPN이나 Systems Manager Session Manager 같은 대안도 검토할 수 있다. Session Manager는 적절한 IAM 권한, SSM Agent 및 서비스 연결이 준비된 환경에서 인바운드 SSH 포트를 열지 않고 관리 세션을 제공할 수 있다.

## 12. Public NAT Gateway와 Elastic IP

NAT(Network Address Translation)는 IP 주소 변환을 뜻한다. 실습의 Public NAT Gateway는 Private 서버가 공인 IP 없이 외부 IPv4 목적지에 연결을 시작할 수 있게 한다. EIP(Elastic IP)는 AWS에서 할당받는 공인 IPv4 주소다.

일반적인 Public NAT Gateway 경로는 다음 조건이 필요하다.

| 확인 대상 | 필요 조건 |
| --- | --- |
| Private Subnet Route Table | 외부 목적지 경로의 Target이 NAT Gateway |
| NAT Gateway | 사용 가능 상태, Public Subnet에 배치된 실습형 Zonal NAT |
| Public Subnet Route Table | IGW로 향하는 인터넷 경로 |
| EIP 및 IGW | NAT의 인터넷 통신을 위한 공인 주소·VPC 연결 |
| 보안 정책 | 서버 SG outbound와 관련 NACL, OS 정책 허용 |

Public NAT Gateway는 소스 IP 및 필요 시 포트를 변환한다. 인터넷으로 나갈 때 IGW와 EIP를 통해 공인 IPv4 주소가 사용된다. 내부에서 시작한 연결의 반환 트래픽은 전달되지만, 인터넷이 임의로 새로운 연결을 시작해 Private 서버에 직접 접속하는 기능은 아니다. NAT Gateway 자체에는 Security Group을 직접 연결하지 않는다.

이번에는 비용과 실습 복잡도를 줄이기 위해 NAT Gateway 하나를 공유했다. Zonal NAT를 여러 AZ의 Private Subnet이 공유하면 해당 NAT가 속한 AZ 장애 시 다른 AZ의 outbound도 영향을 받을 수 있다. 운영 환경에서는 AZ별 Zonal NAT 또는 현재 AWS가 제공하는 Regional NAT Gateway의 지원 범위·특성을 비교할 수 있다. 이날 실제 구현은 Public Subnet에 둔 단일 Zonal NAT이며, Regional NAT를 사용했다는 뜻은 아니다.

## 13. Security Group과 접근 제어

![역할별 Security Group의 인바운드 허용 관계](../../images/kt-cloud-bootcamp-20260522/security-groups.svg)

SG(Security Group, 보안 그룹)는 EC2 네트워크 인터페이스나 Load Balancer 등 지원하는 리소스에 연결하는 상태 저장 방식의 접근 제어 정책이다. 허용된 연결의 응답 트래픽은 상태를 기반으로 처리된다.

| 대상 SG | 인바운드 프로토콜·포트 | Source |
| --- | --- | --- |
| Bastion SG | TCP 22 | 승인된 관리자 IP 대역 |
| CLB SG | TCP 80 | 공개 웹 서비스 사용자 범위 |
| Web SG | TCP 22 | Bastion SG |
| Web SG | TCP 80 | CLB SG |

이 표는 실습에서 의도한 역할별 접근 관계와 운영 권장 관리 범위를 정리한 것이다. 당시 Bastion SSH의 실제 Source가 특정 IP였는지 전체 IPv4였는지는 원본에서 확정되지 않는다. 공개 웹 서비스의 HTTP 접근은 필요한 공개 범위로, 관리자 SSH는 제한된 범위로 허용하는 것이 적절하다.

Web SG에 Bastion SG를 Source로 지정하면 해당 SG를 가진 네트워크 인터페이스에서 오는 허용 조건의 통신을 받는다. SG 참조는 다른 SG의 규칙 전체를 복사하거나 원래 인터넷 클라이언트의 신원을 자동 상속하는 방식은 아니다.

아웃바운드도 필요한 범위로 관리한다. 예를 들어 CLB SG에는 백엔드 요청과 Health Check 포트로의 outbound가 필요하고, Bastion은 Web 서버 TCP 22로 연결할 수 있어야 한다. NAT를 사용하는 Web 서버는 패키지 저장소 등 필요한 외부 목적지로 연결을 시작할 수 있어야 한다.

| 구분 | Security Group | Network ACL (네트워크 접근 제어 목록) |
| --- | --- | --- |
| 적용 단위 | 지원 리소스의 네트워크 인터페이스 등 | Subnet |
| 규칙 | 허용 규칙 | 허용 및 거부 규칙 |
| 연결 상태 | Stateful | Stateless |
| 응답 트래픽 | 허용된 연결의 응답 자동 처리 | 양방향 및 필요한 응답 포트 규칙 검토 |

운영에서는 OS 방화벽, 서비스 Listen 주소, SELinux 등 서버 내부 정책도 별도 확인한다. SG가 허용한다고 애플리케이션이 반드시 정상 응답하는 것은 아니다.

## 14. EC2 웹서버 준비

팀의 EC2 담당자는 Amazon Linux 2023을 사용하는 Web1/Web2에 Apache를 설치하고 응답 문구를 다르게 설정했다. 이 작업은 팀원 담당 범위였다. 서버의 공인 IP는 비활성화하고 Private Subnet에 배치했다.

다음 명령은 새로 생성한 실습 서버에서 사용하는 재현용 예시다. 운영 중인 웹 콘텐츠를 덮어쓰지 않도록 대상과 기존 파일을 확인한다.

```bash
sudo dnf install httpd
sudo systemctl enable --now httpd
systemctl is-active httpd
sudo ss -lntp
```

```bash
# Web1에서만, 새 실습 서버의 index.html을 생성하는 예시
printf 'web1\n' | sudo tee /var/www/html/index.html
curl -i http://127.0.0.1/
```

Web2에서는 web2라는 별도 문구를 사용한다. 서로 다른 응답을 설정하면 CLB를 통해 어느 서버의 응답을 받은 것인지 구분할 수 있다. 이 구분은 요청 분산의 기능 확인에 도움이 되지만 응답 분포의 통계적 균형이나 처리량을 입증하지는 않는다.

## 15. 내가 담당한 Classic Load Balancer

![Classic Load Balancer의 Listener, 등록 인스턴스 및 Health Check](../../images/kt-cloud-bootcamp-20260522/clb-health.svg)

CLB(Classic Load Balancer)는 AWS Elastic Load Balancing의 이전 세대 제품이다. 이번 실습에서는 HTTP 웹 트래픽을 전달하도록 구성했다. 실제 선택한 제품은 CLB이므로 Application Load Balancer(ALB)의 Target Group 및 Listener Rule 구조로 바꾸어 설명하지 않는다.

| 설정 | 당시 실습 기록 |
| --- | --- |
| Scheme | Internet-facing |
| Load Balancer Listener | HTTP 80 |
| Instance Protocol / Port | HTTP 80 |
| 연결 서브넷 | Public Subnet |
| 등록 인스턴스 | Web1, Web2 |
| Health Check | HTTP 80, 경로 / |
| 접속 검증 | CLB DNS를 사용한 웹 요청 |

먼저 팀이 구성한 VPC와 Public Subnet, Web 인스턴스 상태를 확인한 뒤 CLB를 생성했다. HTTP 80 Listener를 Web 서버의 HTTP 80으로 연결하고 Web1/Web2를 등록했다. Health Check가 정상으로 판정할 수 있도록 HTTP 경로를 설정하고 상태를 확인했다. 마지막으로 CLB의 DNS 이름을 통해 외부에서 웹페이지 응답을 확인했다.

Health Check(헬스 체크)는 등록 인스턴스가 서비스 요청을 처리할 수 있는지 주기적으로 확인하는 검사다. CLB의 HTTP/HTTPS 헬스 체크는 설정된 시간 조건 내 HTTP 200 응답을 요구한다. 단순히 EC2 인스턴스 상태가 Running이거나 TCP 연결이 열린 것만으로 HTTP 검사가 성공하는 것은 아니다.

| 상태 | 의미 |
| --- | --- |
| InService | 설정한 정상 판정 조건을 만족한 등록 인스턴스 |
| OutOfService | 등록되었으나 검사 조건을 만족하지 못하거나 기타 사유로 서비스 대상에서 제외된 상태 |

원본에는 Web1/Web2 등록 및 InService 확인을 담당 업무로 정리한 기록이 있다. 다만 당시 상태 화면의 전체 원본과 개별 시간별 상태 전이를 이번에 전수 재검증한 것은 아니다. Health Check의 interval, timeout, 정상·비정상 임계 횟수, Cross-Zone 설정의 실제 값은 확정하지 않았다.

Cross-Zone Load Balancing을 활성화하면 각 CLB 노드는 활성화된 AZ 전체의 등록 인스턴스를 대상으로 분산할 수 있다. 이번 실습에서는 Web 서버 두 대의 응답을 확인하는 데 초점을 두었다. 정확히 web1 → web2 순서로 반복되거나 두 서버가 항상 50%씩 처리한다고 볼 수 없다.

현재 신규 HTTP(S) 서비스에서는 ALB가 적합한 경우가 많다. CLB는 인스턴스를 직접 등록하지만 ALB는 Target Group을 통해 대상과 상태 검사를 관리한다. CLB 실습은 Listener, 백엔드 등록, Health Check, 외부 진입점 및 접근 제어 같은 기본 원리를 이해하는 데 의미가 있다.

## 16. 통합 검증 결과

![세 가지 통신 경로의 검증 범위](../../images/kt-cloud-bootcamp-20260522/validation-paths.svg)

외부 서비스, 관리 접속, 서버 outbound는 목적과 경로가 다르므로 별도로 확인했다.

| 검증 | 원본에 남은 결과 | 확인할 수 있는 범위 |
| --- | --- | --- |
| 외부 브라우저 → CLB DNS | web2 응답 | CLB를 경유한 Web2 웹 응답 |
| CLB 백엔드 등록 및 확인 | Web1/Web2 등록·Health Check 확인 기록 | 등록과 상태 확인 수행 |
| 관리자 → Bastion → Web | Bastion 및 Web1/Web2 SSH 접속 기록 | 팀 관리 접속 경로 |
| Web2 → 외부 HTTP | curl google.com에서 301 응답 | Web2의 외부 HTTP 요청·응답 |
| Web2 → 외부 IP | ping 8.8.8.8, 3개 송신·3개 수신·0% 손실 기록 | 해당 시점 ICMP 왕복 통신 |

원본의 브라우저 응답은 web2로 구체적으로 기록되어 있다. 두 서버를 대상으로 한 장시간 부하 시험이나 요청별 분산 로그는 남아 있지 않다. 반복 응답의 통계, 장애 전환 시간, 모든 보안 차단 조건을 검증했다고 확대하지 않는다.

Web2의 301 응답은 외부 서버의 리다이렉트 응답을 수신했다는 뜻이다. 200 응답이나 리다이렉트 이후의 HTTPS 연결 성공까지 입증하지 않는다. ICMP 손실률 0%는 세 개의 테스트 패킷에 대한 결과이며 모든 인터넷 서비스의 연결 성공이나 지속적인 가용성을 의미하지 않는다.

### 재현할 때 사용할 검증 명령

```bash
# 외부 클라이언트: 실제 승인된 CLB DNS를 환경변수에 지정
: "${CLB_DNS:?Set the approved lab CLB DNS first}"
getent ahostsv4 "$CLB_DNS"
curl -i --connect-timeout 5 --max-time 10 "http://$CLB_DNS/"
```

```bash
# Private Web2 내부: 외부 통신 확인 예시
ip route
getent hosts example.com
curl -I --connect-timeout 5 --max-time 10 https://example.com/
ping -c 3 8.8.8.8
```

외부 서비스에 대한 확인 명령은 당시와 별도로 구성한 재현 예시다. 검증 대상에 따라 ICMP를 허용하지 않아 ping이 실패해도 TCP/HTTPS 연결이 정상일 수 있다. DNS 조회와 IP 통신을 나누면 이름 해석 문제와 네트워크 경로 문제를 구분하기 쉽다.

## 17. 장애 대응 순서

| 증상 | 먼저 확인 | 다음 확인 |
| --- | --- | --- |
| CLB DNS 해석 실패 | DNS 이름 및 리전 | CLB 생성·사용 가능 상태, DNS 환경 |
| CLB HTTP 오류 | Listener 및 백엔드 상태 | SG, Health Check, Apache 로그 |
| OutOfService | HTTP 검사 경로와 응답 코드 | 포트, SG outbound/inbound, NACL, OS 정책 |
| Bastion SSH 불가 | 공인 주소·경로·SG TCP 22 | SSH 서버 상태, 호스트 키, 사용자 인증 |
| Bastion 경유만 실패 | 대상 사설 주소, ProxyJump 설정 | Web SG Source, 라우팅, 포워딩 정책 |
| Private 서버 인터넷 불가 | Private Route Table과 NAT 상태 | Public Route Table, EIP, IGW, NACL |
| IP 연결은 되지만 도메인 실패 | DNS 설정 및 이름 조회 | VPC DNS 설정, Resolver, OS 설정 |

CLB 장애에서는 백엔드 서버 자체의 HTTP 응답과 CLB의 Health Check 상태를 분리해서 확인한다. Bastion을 이용한 점검은 관리 경로의 증거가 될 수 있지만 외부 HTTP 서비스 경로와 동일한 테스트는 아니다.

실습 종료 후에는 사용하지 않는 CLB, EC2, NAT Gateway, EIP 등 과금 대상 리소스를 담당자와 협의해 정리해야 한다. 실제 삭제 완료 시점과 비용은 이번 원본에서 확인하지 못했으므로 완료했다고 기록하지 않는다.

## 18. 2주차 정리

이번 주에는 ACL로 접근을 제어하고 VLAN으로 네트워크를 분리하며 HSRP와 Load Balancer로 장애 대응 구조를 학습했다. Linux에서는 파일, 계정, 서비스와 SSH를 구성했다. 금요일 팀 실습에서는 이러한 개념을 VPC 네트워크와 웹 서버 운영 구조에 연결했다.

중요한 것은 세 가지 경로를 서로 바꾸어 생각하지 않는 것이다. CLB는 외부 사용자 요청의 진입점이고 Bastion은 관리자 접속을 통제하는 중계 서버이며 NAT Gateway는 내부에서 시작하는 인터넷 연결의 출구다.

내가 담당한 CLB의 구성만으로 VPC 전체가 정상이라고 판단할 수 없었다. 다른 팀원이 구성한 서브넷·라우팅·웹서버·관리 경로와 함께 검증해야 전체 서비스를 사용할 수 있었다.

## 참고 자료

- [GNU Bash Reference Manual](https://www.gnu.org/software/bash/manual/bash.html)
- [RFC 4252 - SSH Authentication Protocol](https://www.rfc-editor.org/rfc/rfc4252.html)
- [RFC 4253 - SSH Transport Layer Protocol](https://www.rfc-editor.org/rfc/rfc4253.html)
- [RHEL 8 - Configuring and managing networking](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/8/html-single/configuring_and_managing_networking/index)
- [AWS VPC - Subnet CIDR blocks](https://docs.aws.amazon.com/vpc/latest/userguide/subnet-sizing.html)
- [AWS VPC - NAT gateway use cases](https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-scenarios.html)
- [AWS VPC - NAT gateway basics](https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-basics.html)
- [AWS VPC - Regional NAT gateways](https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateways-regional.html)
- [Classic Load Balancer - Health checks](https://docs.aws.amazon.com/elasticloadbalancing/latest/classic/elb-healthchecks.html)
- [Classic Load Balancer - Cross-zone load balancing](https://docs.aws.amazon.com/elasticloadbalancing/latest/classic/enable-disable-crosszone-lb.html)
