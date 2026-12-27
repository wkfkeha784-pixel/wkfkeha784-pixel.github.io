---
title: 10.21 - Python 예외 처리와 좌표 조회
draft: false
date: 2026-12-28T00:00:00+09:00
record_period: 학습일 2026.10.21
description: 입력 변환, 예외 처리, 튜플 키를 이용한 조회를 정리한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 22주차
record_type: daily
study_date: '2026-10-21'
slug: kt-cloud-bootcamp-20261021
tags:
- Python
- Exceptions
- Dictionary
---

## 예외가 의미하는 것

프로그램은 문법이 맞아도 실행 중 실패할 수 있다. 이날 리스트 접근, 잘못된 속성 호출, 0으로 나누기 등을 통해 오류 종류를 확인했다.

| 예외 | 수업 사례 |
| --- | --- |
| AttributeError | 리스트에서 `a.len()` 호출 |
| IndexError | 존재하지 않는 리스트 위치 조회 |
| ZeroDivisionError | `3 / 0` |
| ValueError | 숫자로 변환할 수 없는 입력 |

리스트 길이는 내장 함수 `len(a)`로 구한다. 0을 3으로 나누는 것은 0.0이지만 3을 0으로 나누는 것은 오류다.

## 입력 파싱과 예외 처리

좌표를 쉼표로 구분해 입력받는 코드에서 `split(',')`은 문자열 목록을 만들고, `map(int, ...)`은 각 요소의 숫자 변환을 지연 수행하는 반복자를 반환한다. 두 변수에 펼쳐 넣으면 요소 수 또한 맞아야 한다.

![좌표 입력에서 정상 처리 또는 오류 처리까지](../../images/kt-cloud-bootcamp-20261021/exception-flow.svg)

```python
def parse_coords(text):
    try:
        x, y = map(int, text.split(","))
        return x, y
    except ValueError:
        return None

assert parse_coords("1,0") == (1, 0)
assert parse_coords("a,0") is None
assert parse_coords("1,2,3") is None
print(parse_coords("1,0"))
```

예외 처리 범위를 좁히면 예상한 오류와 코드 자체의 결함을 구분하기 쉽다. `except ValueError as e`처럼 예외 객체를 받아 메시지를 확인할 수도 있다.

## 계산 조건과 raise

수업에서는 예외뿐 아니라 프로그램이 정한 조건을 만족하지 못할 때 `raise`로 오류를 발생시키는 방법도 다뤘다. 배열의 값과 인덱스 자체가 유효한지, 나눗셈의 분모가 0인지 확인해야 한다.

```python
def divide(a, b):
    if b == 0:
        raise ValueError("분모는 0일 수 없습니다.")
    return a / b

assert divide(10, 2) == 5
try:
    divide(10, 0)
except ValueError as e:
    assert str(e) == "분모는 0일 수 없습니다."
else:
    raise AssertionError("예외가 발생해야 합니다.")
print("정상·예외 경로 확인")
```

실제 수업 기록에는 인덱스를 입력해 계산한 5.0과 4.0의 결과 및 오류 조건 실험이 남아 있다. 위 코드는 별도로 동작을 확인하기 쉽도록 단순화한 예제다.

## 튜플 키를 활용한 캠퍼스 조회

캠퍼스 지도에서는 좌표와 건물명을 연결했다. 두 정수의 튜플은 해시 가능하므로 딕셔너리의 키로 사용할 수 있다.

![좌표 키와 건물 조회 구조](../../images/kt-cloud-bootcamp-20261021/campus-map.svg)

```python
campus_map = {
    (0, 0): "본관",
    (0, 1): "도서관",
    (1, 0): "학생식당",
    (1, 1): "체육관",
}

def get_building_info(coords):
    if coords in campus_map:
        return campus_map[coords], "등록"
    return None, "미등록"

assert get_building_info((0, 1)) == ("도서관", "등록")
assert get_building_info((2, 2)) == (None, "미등록")
print(get_building_info((1, 0)))
```

이 예제는 수업에서 사용한 좌표와 조회 구조를 바탕으로 구성했다. 조회·등록·종료 메뉴는 요구사항 및 일부 작성 코드가 남아 있으며 완성 프로그램 실행은 확인되지 않았다.

## 복습

입력 파싱, 등록 여부 조회, 계산 실패는 서로 다른 문제다. 오류를 모두 같은 방식으로 숨기기보다는 실패 지점을 좁혀 적절한 결과나 메시지를 전달해야 한다. 인프라 자동화에서도 잘못된 설정값은 외부 리소스를 변경하기 전에 검사하는 것이 좋다.

### 참고자료

- [Python Tutorial — Errors and Exceptions](https://docs.python.org/3/tutorial/errors.html)
- [Python Tutorial — Data Structures](https://docs.python.org/3/tutorial/datastructures.html)
