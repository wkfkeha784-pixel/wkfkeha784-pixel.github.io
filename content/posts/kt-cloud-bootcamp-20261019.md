---
title: 10.19 - Python 실행 환경·모듈·입력과 자료형
draft: false
date: 2026-12-28T00:00:00+09:00
record_period: 학습일 2026.10.19
description: Python 실행 환경과 모듈 가져오기, 자료형 변환 및 난수 기초를 정리한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 22주차
record_type: daily
study_date: '2026-10-19'
slug: kt-cloud-bootcamp-20261019
tags:
- Python
- Module
- Data Types
---

## Python 실행 환경과 모듈

Bash로 VM 관리를 자동화한 뒤 Python 기초 문법으로 넘어갔다. 이날은 소스 파일을 작성하는 도구와 실제 코드를 실행하는 인터프리터의 관계부터 확인했다. 강의 기록에는 Windows의 IDLE과 VS Code, Python 3.15.0 표시가 남아 있다. 가상환경을 구성했다는 기록은 없다.

| 구분 | 역할 |
| --- | --- |
| 인터프리터 | Python 코드를 실행 |
| IDLE·VS Code | 코드 작성 및 실행 환경 연결 |
| 모듈 | 재사용할 함수와 정의를 담은 단위 |
| pip | Python 패키지를 설치하는 도구 |

편집기에서 선택한 인터프리터와 패키지를 설치한 인터프리터가 다르면 설치한 모듈을 불러오지 못할 수 있다. 같은 실행 환경인지 확인하는 것이 먼저다.

## 함수와 모듈을 가져오는 방법

함수는 입력을 받아 작업하고 결과를 반환하는 단위다. 모듈을 가져오면 해당 모듈이 제공하는 함수를 활용할 수 있다.

![모듈을 불러와 함수를 호출하는 구조](../../images/kt-cloud-bootcamp-20261019/module-flow.svg)

```python
import math
from math import pi

radius = 3
circumference = 2 * pi * radius
area = pi * radius ** 2
print(round(circumference, 2), round(area, 2))
assert round(circumference, 2) == 18.85
assert round(area, 2) == 28.27
assert math.isclose(math.sin(1), 0.8414709848078965)
```

`import math`는 이름 공간을 유지하므로 `math.sin()`처럼 호출한다. `from math import pi`는 현재 이름 공간에서 `pi`를 직접 사용할 수 있게 한다. 삼각함수의 각도 단위는 라디안이다.

## 입력값과 자료형

`input()`의 반환값은 문자열이다. 수업 중 숫자처럼 보이는 문자열을 더하면 1020이 되고 뺄셈은 오류가 발생한다는 점을 확인했다. 계산하려면 적절한 숫자형으로 변환해야 한다.

```python
a, b = "10", "20"
assert a + b == "1020"
assert int(a) + int(b) == 30
print(int(a) + int(b))
```

![문자열 연결과 숫자 덧셈 비교](../../images/kt-cloud-bootcamp-20261019/input-types.svg)

출력 형식으로 소수점 자릿수를 제한하는 것과 실제 값의 자료형을 변환하는 것은 다르다. 여러 줄 문자열은 문자열 리터럴이며 주석 문법 자체는 아니다.

## 난수와 범위

수업에서는 `random.random()`, `uniform()`, `randrange()`, `shuffle()`을 다뤘으며, 중복 없는 번호 묶음을 생성하는 실습도 진행했다. `randrange(1, 46)`에서는 46이 제외된다. `shuffle()`은 리스트 자체를 섞고 반환값은 None이다.

```python
import random

rng = random.Random(7)
values = rng.sample(range(1, 46), 6)
assert len(set(values)) == 6
assert all(1 <= n <= 45 for n in values)
print("범위와 중복 검사 통과")
```

위 코드는 동작 확인용 보완 예제다. 기존 실습 결과의 난수값을 재현하려는 목적은 아니다. 일반 난수는 인증 토큰과 같은 보안 목적에 적합하지 않다.

## 직접 만든 모듈과 패키지

원의 둘레를 구하는 함수에 반지름을 직접 전달하면 사용자 입력 부분과 계산 부분을 분리할 수 있다. 모듈을 가져올 때 최상위 코드도 실행되므로 직접 실행용 코드는 `if __name__ == "__main__":` 아래 두면 불필요한 실행을 줄일 수 있다.

일반 패키지는 `__init__.py`로 초기화할 수 있으며, 이름 공간 패키지는 이 파일이 없어도 구성할 수 있다. `__all__`은 별표 가져오기의 공개 이름 목록이지 접근 제어 기능은 아니다.

Windows 전용 `sys.getwindowsversion()`과 turtle GUI도 강의 범위에 있었으나 다른 운영체제에서 같은 동작을 보장하지 않으며 GUI 실행 결과는 확인하지 못했다.

## 복습

입력과 계산의 분리, 모듈 재사용, 자료형 변환이 이날의 핵심이다. 이후 서버 인벤토리나 설정값을 다룰 때도 문자열을 그대로 계산하지 않고 변환과 범위 확인을 먼저 적용할 수 있다.

### 참고자료

- [Python Tutorial — Modules](https://docs.python.org/3/tutorial/modules.html)
- [Python — random](https://docs.python.org/3/library/random.html)
- [Python Tutorial — An Informal Introduction](https://docs.python.org/3/tutorial/introduction.html)
