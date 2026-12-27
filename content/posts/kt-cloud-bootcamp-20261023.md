---
title: 10.23 - Python 함수·클래스·상속
draft: false
date: 2026-12-28T00:00:00+09:00
record_period: 학습일 2026.10.23
description: 함수와 변수 범위, 인스턴스 상태 및 상속을 정리한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 22주차
record_type: daily
study_date: '2026-10-23'
slug: kt-cloud-bootcamp-20261023
tags:
- Python
- Functions
- OOP
---

## 함수와 변수의 범위

함수에 값을 전달하고 결과를 반환하는 구조를 실습했다. 개인 기록에는 `plus(100, 200)`의 결과 300, 계산기 덧셈 결과 3.0이 남아 있다. 인자의 수가 가변적일 때 사용하는 `*args`와 간단한 익명 함수인 lambda도 강의에서 소개했다.

```python
def plus(a, b):
    return a + b

def total(*values):
    return sum(values)

assert plus(100, 200) == 300
assert total(1, 2, 3) == 6
print(plus(100, 200))
```

함수 내부에서 일반적으로 대입한 변수는 지역 변수다. `global`을 사용하면 모듈 전역 이름에 대입할 수 있지만, 함수 간 데이터 흐름을 명확하게 유지하려면 인자와 반환값을 우선 사용하는 편이 좋다.

## 클래스와 인스턴스

클래스는 상태와 관련 동작을 함께 정의하는 방법이다. 수업에서는 Car 클래스로 자동차마다 속도와 와이퍼 상태가 별도로 유지되는지 확인했다.

![클래스 정의와 별도 인스턴스 상태](../../images/kt-cloud-bootcamp-20261023/instances.svg)

```python
class Car:
    count = 0

    def __init__(self, name, speed=0):
        self.name = name
        self.speed = speed
        self.wiper = False
        Car.count += 1

    def accelerate(self, amount):
        self.speed += amount

    def set_wiper(self, active):
        self.wiper = active

audi = Car("Audi")
benz = Car("Benz", 30)
audi.accelerate(30)
audi.set_wiper(True)
assert (audi.speed, benz.speed) == (30, 30)
assert audi.wiper and not benz.wiper
assert Car.count == 2
print(audi.name, audi.speed, benz.name, benz.speed)
```

수업에서는 여러 자동차의 초기 속도, 가속 후 속도, 와이퍼 상태를 확인했다. 위 예제는 그 동작을 작게 재구성한 것이다. `self`는 호출 대상 인스턴스를 나타내며 서로 다른 객체의 속성은 별도로 저장된다. 클래스 속성 count는 생성자에서 증가시켰으며 해당 Python 실행 범위 안의 생성 횟수다. 여러 프로세스의 전체 인스턴스를 자동으로 집계하지는 않는다.

## 상태 변경 시 주의할 점

와이퍼 실습에서 비교와 대입의 차이를 확인했다. `self.wiper == True`는 비교만 수행하고 상태를 바꾸지 않는다. 상태 변경에는 대입이 필요하다. 또한 인스턴스 속성과 메서드에 같은 이름을 사용하면 속성이 호출할 메서드를 가릴 수 있다. 위 예제는 `wiper`와 `set_wiper()`를 분리했다.

## 상속과 메서드 재정의

공통 속성과 동작을 부모 클래스에 정의하고, 자식 클래스에서 필요한 동작을 달리 구현할 수 있다. 수업에서는 Truck과 Sedan에서 서로 다른 속도 제한 동작을 확인했다.

![부모 클래스와 자식 클래스의 동작 재정의](../../images/kt-cloud-bootcamp-20261023/inheritance.svg)

```python
class Vehicle:
    def max_speed(self):
        raise NotImplementedError

class Truck(Vehicle):
    def max_speed(self):
        return 200

class Sedan(Vehicle):
    def max_speed(self):
        return 150

vehicles = [Truck(), Sedan()]
assert [v.max_speed() for v in vehicles] == [200, 150]
print([v.max_speed() for v in vehicles])
```

이 숫자는 수업 예제의 제한값이며 실제 차량의 제원은 아니다. 메서드 내부에 조건을 작성할 때는 조건을 충족하지 않아도 필요한 결과가 반환되는지 확인해야 한다.

## 인프라 모델링과 연결

서버 이름과 요청 사양, 상태를 한 객체로 표현할 수 있지만 Python 객체 자체가 실제 VM이나 Kubernetes 리소스를 생성하는 것은 아니다. Kubernetes에서는 API 객체의 원하는 상태와 관찰된 상태를 구분하고 컨트롤러가 이를 조정한다. 로컬 객체 상태와 외부 시스템 상태를 혼동하지 않는 것이 중요하다.

## 복습

함수는 계산과 동작을 분리하고 클래스는 상태와 동작을 함께 관리한다. 생성자, 인스턴스 속성, 클래스 속성, 상속을 상황에 맞게 활용하면 반복 코드가 줄어든다. 다만 클래스가 필요한지 먼저 판단하고 작은 함수만으로 해결할 수 있는 문제에 복잡한 구조를 강제하지 않는다.

### 참고자료

- [Python Tutorial — More Control Flow Tools](https://docs.python.org/3/tutorial/controlflow.html)
- [Python Tutorial — Classes](https://docs.python.org/3/tutorial/classes.html)
- [Kubernetes — Objects in Kubernetes](https://kubernetes.io/docs/concepts/overview/working-with-objects/)
