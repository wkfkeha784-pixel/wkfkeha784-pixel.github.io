---
title: 10.20 - Python 컬렉션·조건문·반복문
draft: false
date: 2026-12-28T00:00:00+09:00
record_period: 학습일 2026.10.20
description: 문자열과 컬렉션, 조건과 반복을 활용하여 입력 및 데이터 처리 흐름을 정리한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 22주차
record_type: daily
study_date: '2026-10-20'
slug: kt-cloud-bootcamp-20261020
tags:
- Python
- Collections
- Control Flow
---

## 문자열과 출력 형식

문자열을 잘라 사용하거나 목록으로 나누고 다시 연결하는 연습을 했다. f-string의 너비와 정밀도는 출력 모양을 지정하며 원래 값을 변경하지 않는다. 문자열은 불변 자료형이다.

```python
value = 3.14159
assert f"{value:.2f}" == "3.14"
assert value == 3.14159
assert "cloud".find("x") == -1
assert "-".join("a,b,c".split(",")) == "a-b-c"
print(f"{value:.2f}")
```

`find()`는 찾지 못하면 -1을 반환하지만 `index()`는 ValueError를 발생시킨다. 검색 실패를 정상 분기로 처리할지 예외로 처리할지에 따라 선택한다.

## 리스트·튜플·딕셔너리

수업에서는 2차원 리스트에서 행과 열을 선택하고 튜플 좌표와 학생 정보 딕셔너리를 다뤘다. 자료형을 고를 때는 저장되는 정보의 모양뿐 아니라 변경 가능성과 조회 방법을 고려한다.

![Python 주요 컬렉션의 접근 방식](../../images/kt-cloud-bootcamp-20261020/collections.svg)

| 자료형 | 접근 | 특징 |
| --- | --- | --- |
| list | 인덱스 | 요소 추가·수정 가능 |
| tuple | 인덱스 | 요소 위치의 참조 변경 불가 |
| dict | 키 | 키로 값 조회, 키는 해시 가능해야 함 |

```python
matrix = [[1, 2], [3, 4]]
assert matrix[1][0] == 3
items = [3, 1, 2]
assert sorted(items) == [1, 2, 3]
assert items == [3, 1, 2]
assert items.sort() is None
assert items == [1, 2, 3]
inventory = {"web": "running", "db": "stopped"}
assert inventory.get("cache") is None
assert "web" in inventory
print(matrix[1][0])
```

`append()`는 객체 하나를 추가하고 `extend()`는 반복 가능한 객체에서 요소를 꺼내 추가한다. 튜플 하나짜리는 `(10,)`처럼 쉼표가 필요하다. 튜플 내부에 가변 객체가 있으면 그 객체의 내용은 바뀔 수 있다. 사전에 없는 키를 대괄호로 조회하면 KeyError가 발생하며 `get()`은 기본값을 지정할 수 있다.

## 조건문과 논리

`if`는 조건이 참일 때 실행된다. 비교는 `==`, 대입은 `=`이다. 빈 문자열이나 빈 컬렉션, 0 등은 조건식에서 거짓으로 평가될 수 있다. 나머지 연산 `% 2`를 이용해 홀수와 짝수를 분리하는 실습을 했다.

## 반복문과 종료 조건

반복 횟수를 알고 있다면 `for`와 `range()`가 편리하다. 조건에 따라 계속 실행하는 메뉴처럼 종료 시점을 입력으로 결정하는 경우에는 `while`을 쓸 수 있다.

![for와 while의 반복 방식 비교](../../images/kt-cloud-bootcamp-20261020/loops.svg)

```python
assert sum(range(1, 11)) == 55
n, total = 0, 0
while n <= 10:
    total += n
    n += 1
assert total == 55
assert [i for i in range(1, 6) if i % 2] == [1, 3, 5]
print(total)
```

수업에서도 0부터 10까지의 합 55를 확인했다. `range()`의 끝값은 포함되지 않는다. `continue`를 사용하는 while문에서 증가식을 건너뛰면 반복이 종료되지 않을 수 있으므로 주의한다.

## 메뉴 프로그램

학생 정보와 반복 입력을 활용한 간단한 메뉴를 작성했다. 메뉴 선택 4에서 종료하는 실습 기록은 확인되지만 표현식 계산과 합산을 포함한 전체 편집 코드의 실행 결과는 남아 있지 않다.

사용자가 입력한 표현식을 `eval()`에 직접 넘기는 방식은 임의 코드 실행 위험이 있다. 산술 계산 메뉴라면 연산자와 피연산자를 따로 받아 허용된 연산만 수행하는 편이 안전하다.

## 복습

문자열 처리와 컬렉션 조회는 서버 목록이나 설정값 처리의 기본이다. 조건문에서 값의 존재 여부를 확인하고, 반복문에서 각 항목을 처리하되 종료 조건을 분명하게 두는 것이 중요하다. Pandas는 이날 참고 자료로 예고되었으며 실제 데이터프레임 실습 완료로 보지는 않는다.

### 참고자료

- [Python Tutorial — Data Structures](https://docs.python.org/3/tutorial/datastructures.html)
- [Python Tutorial — More Control Flow Tools](https://docs.python.org/3/tutorial/controlflow.html)
- [Python — Built-in Types](https://docs.python.org/3/library/stdtypes.html)
