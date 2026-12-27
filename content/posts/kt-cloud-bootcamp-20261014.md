---
title: 10.14 - Bash 정규표현식과 KVM VM 생성·SSH 검증
draft: false
date: 2026-12-28T00:00:00+09:00
record_period: 학습일 2026.10.14
description: 입력 검증에서 QCOW2·virt-install·VM 상태·SSH를 확인하는 흐름을 정리한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 21주차
record_type: daily
study_date: '2026-10-14'
slug: kt-cloud-bootcamp-20261014
tags:
- Linux
- Bash
- KVM
- libvirt
- Regex
- SSH
---

전날 작성하던 Bash 메뉴를 이어서 KVM(Kernel-based Virtual Machine) 가상머신을 생성하는 흐름으로 확장했다. 입력값을 검증하고 이미지와 하드웨어 사양을 선택한 다음 실제 VM과 게스트 접속 상태를 확인하는 과정이다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. 정규표현식과 입력 검사

gawk는 텍스트를 레코드와 필드로 나누고 조건에 맞는 데이터를 처리하는 AWK 구현이다. `-F:`는 콜론을 필드 구분자로 지정하며, `$0`은 현재 행 전체, `$1`은 첫 번째 필드를 의미한다.

| 입력 | 허용 패턴 |
| --- | --- |
| OS 메뉴 | `^[1-4]$` |
| VM 이름 | `^[a-zA-Z0-9]{5,10}$` |
| Flavor 번호 | `^[1-3]$` |

정규표현식의 시작과 끝 앵커인 `^`, `$`를 함께 사용하면 입력 전체를 검사할 수 있다. `[1-4]`만 검사하면 `12`처럼 허용하지 않을 값도 일부 일치할 수 있다.

아래는 실제 VM을 생성하지 않고 입력 검증 원리만 확인할 수 있는 Bash 예제다.

```bash
for value in 1 4 12 invalid; do
  if [[ "$value" =~ ^[1-4]$ ]]; then
    printf '%s: valid\n' "$value"
  else
    printf '%s: invalid\n' "$value"
  fi
done
```

while은 조건 명령이 성공하는 동안 반복한다. continue는 이번 반복의 나머지를 건너뛰고, break는 반복문을 빠져나간다. 중첩 반복문인 경우 `break 2`로 두 단계까지 종료할 수 있다.

## 2. QCOW2 이미지와 VM 생성

![입력 검증부터 VM 생성·접속 확인까지의 흐름](../../images/kt-cloud-bootcamp-20261014/kvm-provision.svg)

QCOW2(QEMU Copy On Write version 2)는 가상머신 디스크 이미지 형식이다. 수업에서는 베이스 이미지를 새 디스크에 복사하고 게스트 설정을 준비한 뒤 CPU·메모리와 디스크를 연결해 VM을 생성하는 흐름을 학습했다.

| Flavor 번호 | 이름 | vCPU | RAM(수업 표기 MB) |
| --- | --- | ---: | ---: |
| 1 | m1.small | 1 | 512 |
| 2 | m1.medium | 1 | 1024 |
| 3 | m1.large | 2 | 2048 |

`cp`는 파일 복제, `virt-customize`는 정지된 게스트 이미지 내부 설정, `virt-install`은 VM 정의 및 실행을 담당한다. 이미지 수정 도구는 기존 이미지 내용을 직접 변경하므로 원본을 보존하고 사용 중인 디스크에는 적용하지 않는다.

수업처럼 사양 선택 전에 디스크를 복사하면 이후 입력이 실패했을 때 불필요한 사본이 남을 수 있다. 실무에서는 모든 입력과 중복 이름, 원본 파일 존재 여부를 검사한 뒤 리소스를 만드는 편이 안전하다.

## 3. 조건식 오류와 구문 검사

실습 화면에는 `[: missing ']'` 오류가 나타났다. `[`는 명령으로 처리되므로 닫는 대괄호와 인자 사이의 공백이 필요하다. Bash 구문 검사로 셸의 문법을 확인하더라도, 실행 시 조건 명령 자체가 반환하는 오류까지 모두 발견하는 것은 아니다.

```bash
bash -n while2.sh
nl -ba while2.sh | sed -n '86,94p'
jobs -l
```

오류 주변의 행과 중단된 작업 상태를 확인하는 명령이다. Ctrl+Z는 프로그램 종료가 아니라 작업 정지이므로 남은 프로세스를 확인해야 한다.

## 4. VM 상태와 SSH 확인

![VM의 실행·주소·SSH 접속을 별도로 확인하는 검증 계층](../../images/kt-cloud-bootcamp-20261014/vm-verification.svg)

libvirt는 가상화 리소스를 관리하는 API와 도구를 제공한다. 그중 virsh를 통해 정의된 도메인과 상태, 네트워크 정보를 조회할 수 있다.

```bash
virsh list --all
virsh domifaddr mylinux1
```

이날 강사 시연에서는 VM `mylinux1`에 사설 IP가 나타났으며 SSH 로그인 후 게스트의 프롬프트까지 확인했다. 이는 해당 시연에서 게스트에 접근했다는 근거다. 모든 OS·사양 조합에서 생성 및 접속 성공을 확인한 것은 아니다.

IP 조회 결과가 나타나지 않아도 VM이 반드시 종료된 것은 아니다. DHCP 임대, 게스트 에이전트, 주소 조회 방식과 부팅 시간을 점검해야 한다. IP 대기 루프에는 최대 재시도 횟수와 시간 제한을 둘 수 있다.

## 5. 생성 자동화에서 보호해야 할 것

- 베이스 이미지, 기존 도메인 및 기존 디스크에 대한 덮어쓰기 방지
- 이미지 복사·설정·VM 생성의 단계별 종료 상태
- SSH 공개키 인증과 비밀정보의 분리
- 실패 시 이번 실행에서 생성한 리소스만 식별하고 정리

파일 존재는 복제 결과, VM running은 가상화 계층 상태, SSH 성공은 게스트의 접근과 인증 상태다. 각각 다른 증거가 필요하다.

## 참고자료

- [GNU Bash Reference Manual](https://www.gnu.org/software/bash/manual/bash.pdf)
- [libguestfs — virt-customize](https://www.libguestfs.org/virt-customize.1.html)
- [libvirt — virsh](https://libvirt.org/manpages/virsh.html)
