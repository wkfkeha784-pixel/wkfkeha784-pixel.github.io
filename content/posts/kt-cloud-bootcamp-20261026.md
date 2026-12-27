---
title: 10.26 - Python Student 클래스·문자열 표현·PyMySQL 보충학습
draft: false
date: 2026-12-28T00:00:00+09:00
record_period: 학습일 2026.10.26
description: 학생 객체의 점수 계산과 클래스 목록, 데이터베이스 트랜잭션을 복습한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 23주차
record_type: daily
study_date: '2026-10-26'
slug: kt-cloud-bootcamp-20261026
tags:
- Python
- OOP
- PyMySQL
- Database
---

10월 26일은 수업에 참석하지 못해 강사 자료로 Python 객체지향과 데이터베이스 연결 개념을 보충했다. 앞서 자동차 클래스로 개별 상태를 다뤘다면, 이번 자료에서는 학생별 점수 계산과 전체 학생 목록을 관리한다.

## 학생별 정보와 메서드

학생 한 명의 이름과 점수를 딕셔너리로 관리할 수도 있지만, 학생마다 공통으로 수행할 총점·평균 계산이 있다면 클래스로 묶을 수 있다. `__init__()`은 객체가 만들어질 때 초기 상태를 설정하고, `self`는 해당 인스턴스를 가리킨다.

![학생 객체별 점수와 공통 계산 메서드](../../images/kt-cloud-bootcamp-20261026/student-objects.svg)

다음은 강사 자료의 성적 입력값을 활용한 복습 예제다. 생성자에서 점수를 저장하고, 총점 계산을 평균 계산에도 재사용한다.

```python
class Student:
    count = 0
    students = []

    def __init__(self, name, korean, math, english):
        self.name = name
        self.scores = (korean, math, english)
        Student.count += 1
        Student.students.append(self)

    def get_sum(self):
        return sum(self.scores)

    def get_average(self):
        return self.get_sum() / len(self.scores)

    def __str__(self):
        return f"{self.name} {self.get_sum()} {self.get_average():.1f}"

    @classmethod
    def all_rows(cls):
        return [str(student) for student in cls.students]

Student("학생 A", 87, 98, 88)
Student("학생 B", 92, 99, 64)
Student("학생 C", 87, 45, 96)

assert Student.count == len(Student.students) == 3
assert Student.all_rows() == [
    "학생 A 273 91.0", "학생 B 255 85.0", "학생 C 228 76.0"
]
print(*Student.all_rows(), sep="\n")
```

| 예제 학생 | 총점 | 평균 |
| --- | ---: | ---: |
| A | 273 | 91.0 |
| B | 255 | 85.0 |
| C | 228 | 76.0 |

## 문자열 표현과 클래스 메서드

강사 자료에는 `to_string()`을 직접 호출하는 방법과 특수 메서드인 `__str__()`을 구현하는 방법이 제시되어 있다. `str(student)`나 `print(student)`가 객체의 문자열 표현을 요구하면 `__str__()`이 사용된다. 이 메서드는 출력하는 대신 문자열을 반환해야 한다.

`@classmethod`로 정의한 메서드는 첫 번째 인자로 클래스 `cls`를 받는다. 개별 학생의 점수는 인스턴스 속성에, 전체 등록 수와 목록은 클래스 속성에 둔다. 자료의 전체 출력 메서드는 복습 예제에서 문자열 목록을 반환하도록 바꿔 계산과 출력을 분리했다.

여기서 count는 누적 등록 횟수일 뿐 현재 살아 있는 객체의 수를 자동으로 나타내지 않는다. 공유 리스트도 프로세스 메모리에 있으므로 다른 프로세스나 재시작 이후의 데이터까지 유지하지 않는다. 운영 서비스에서는 저장소와 객체 목록을 구분해야 한다.

## PyMySQL과 데이터베이스 연결

PyMySQL(파이마이에스큐엘)은 Python에서 MySQL 계열 데이터베이스에 연결하는 클라이언트 라이브러리다. 강사 자료 마지막에는 연결 후 커서를 생성하고 SQL을 실행해 변경을 확정하는 흐름이 소개되어 있었다.

![DB 연결·SQL 실행·트랜잭션 확정 흐름](../../images/kt-cloud-bootcamp-20261026/transaction-flow.svg)

- 연결: 허용된 DB 서버에 최소 권한 계정으로 접속한다.
- 커서: SQL을 실행하고 조회 결과를 가져오는 객체를 사용한다.
- 데이터 변경: 매개변수 바인딩으로 입력값을 전달한다.
- 트랜잭션: 자동 커밋을 끈 경우 성공 시 `commit()`, 실패 시 아직 확정되지 않은 변경을 `rollback()`으로 취소한다.
- 연결 종료: 커서와 연결을 정리한다.

## COMMIT은 백업이 아니다

트랜잭션은 여러 데이터 변경을 함께 처리할 수 있는 작업 단위다. `autocommit=False`로 연결했다면 트랜잭션을 지원하는 테이블의 변경을 명시적으로 확정할 수 있다. 단, MySQL의 DDL(데이터 정의 언어)에는 암묵적 커밋이 발생하는 문장이 있다.

이미 확정한 변경을 일반적인 ROLLBACK으로 되돌릴 수는 없다. 과거 상태 복원이 필요하다면 보상 SQL, 백업 및 시점 복구 등을 별도로 준비해야 한다. 실습에서는 테스트 전용 DB에서 INSERT 후 조회, 미커밋 변경의 롤백, 확정 이후 재연결 조회를 구분해 확인하는 것이 좋다.

이번 자료로는 실제 DB 접속이나 SQL 실행 결과를 확인할 수 없으므로 개념 복습 범위로 정리한다.

### 참고자료

- [Python Tutorial — Classes](https://docs.python.org/3/tutorial/classes.html)
- [PyMySQL — Examples](https://pymysql.readthedocs.io/en/latest/user/examples.html)
- [MySQL — Statements That Cause an Implicit Commit](https://dev.mysql.com/doc/refman/8.4/en/implicit-commit.html)
