---
title: "08.28 - VPC Peering·S3·CloudFront·Private DNS"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.08.28"
description: "VPC 간 사설 통신 경로와 S3 객체 저장소, CloudFront 비공개 Origin 및 Private DNS를 정리했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 15주차"]
record_type: "daily"
study_date: "2026-08-28"
slug: "kt-cloud-bootcamp-20260828"
tags: ["AWS", "VPC Peering", "S3", "CloudFront", "Route 53", "DNS"]
---

앞서 준비한 Backup VPC를 연결하는 절차를 이어서 살펴보고, S3의 객체를 웹 콘텐츠로 제공하는 방법과 사설 DNS를 학습했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. VPC Peering 연결

강사 실습에서는 Peering 요청과 수락 후 양쪽 VPC의 Route Table에 상대 VPC CIDR과 Peering Connection을 추가했다. 연결 상태가 Active이어도 왕복 경로, Security Group, NACL을 모두 확인해야 한다.

Private IP를 대상으로 Ping하는 것은 ICMP 도달성 검사다. SSH나 HTTP가 정상이라는 뜻은 아니므로 실제 서비스 포트도 별도로 검증한다. 개인 AWS 환경에서 Peering과 Ping이 성공했는지는 확인되지 않았다.

## 2. S3 객체 저장소

S3는 파일 시스템의 블록이나 디렉터리가 아닌 객체 단위로 데이터를 관리한다. Bucket은 저장 범위, Key는 Bucket 안에서 객체를 식별하는 이름이다. 객체는 데이터와 메타데이터를 가진다. 같은 Key로 다시 업로드하는 동작은 일반적인 파일 내 일부 수정과 다르다.

| Storage Class 계열 | 고려할 사항 |
| --- | --- |
| Standard | 빈번한 접근 |
| Infrequent Access | 저장 비용과 조회 비용 |
| Glacier 계열 | 조회 방식, 복원 시간 및 최소 저장 기간 |

Lifecycle Rule로 객체를 다른 Storage Class로 전환하거나 만료할 수 있다. 데이터 보존 기간과 복구 요구사항에 맞게 정책을 결정한다.

## 3. S3 정적 웹사이트

강사 실습에서는 HTML 파일을 올리고 S3 Static Website Hosting을 설정하여 웹 페이지를 확인했다. 웹사이트 Endpoint의 공개 방식은 Bucket 공개 접근 차단 설정과 Bucket Policy에 영향을 받는다.

공개 웹사이트 실습을 이유로 일반 데이터 Bucket의 공개 차단을 일괄 해제해서는 안 된다. 공개할 콘텐츠와 비공개 데이터를 별도 관리하는 편이 안전하다.

## 4. CloudFront와 비공개 S3 Origin

CloudFront는 Edge에서 콘텐츠를 캐시하여 요청을 처리한다. 캐시에서 응답할 수 없으면 Origin에 요청한다.

![CloudFront와 비공개 S3 REST Origin의 요청 경로](../../images/kt-cloud-bootcamp-20260828/cloudfront-private-origin.svg)

S3를 비공개로 유지하면서 CloudFront를 통해 배포하려면 일반 S3 REST Origin에 OAC(Origin Access Control)를 적용하는 방식을 사용할 수 있다. S3 Website Endpoint는 Custom Origin으로 취급되며 OAC를 적용할 수 없다.

강사 화면에서는 CloudFront 서비스 주체와 특정 배포 ARN을 조건으로 지정한 정책을 확인했다. 이는 OAC에서 사용하는 권한 제한 방식과 부합하지만 OAC 설정 화면 자체는 기록에 없다.

강사 실습에서 Default Root Object를 test.txt로 지정하고 CloudFront 기본 도메인의 HTTPS 응답을 확인했다. 개인 환경의 배포 성공은 확인되지 않았다.

## 5. 보안과 캐시

Bucket Policy는 Origin 객체 접근 권한을, CloudFront Cache Policy는 캐시 Key와 TTL 등을 제어한다. 캐시 적중 여부와 권한 허용 여부는 서로 다른 상태다.

AWS WAF는 웹 요청 규칙을 적용하는 서비스이며 Shield는 DDoS 대응을 제공한다. 두 서비스는 단순히 모든 요청이 차례로 지나가는 별도 네트워크 홉으로 이해하지 않는다.

## 6. Route 53 Private Hosted Zone

수업 퀴즈는 두 EC2 웹 서버에 내부 이름을 설정하고 ktcloud.pri 도메인에서 이름으로 접근하는 내용이었다. Private Hosted Zone을 필요한 VPC에 연결하고 주소에 해당하는 A Record를 구성하는 방식으로 해결할 수 있다.

VPC의 DNS 지원과 DNS Hostnames 설정을 확인한다. 이름이 Private IP로 해석되어도 실제 연결은 Route와 Security Group 등 네트워크 구성에 의존한다.

Private DNS 복습에서 사용할 읽기 전용 확인 명령이다. 예시 내부 이름은 실제 구성한 Zone과 Record에 맞춰 바꾼다.

~~~bash
dig web1.example.internal
dig web2.example.internal
curl http://web1.example.internal
curl http://web2.example.internal
~~~

`dig`로 사설 주소가 반환되는지 먼저 확인하고, HTTP 요청으로 실제 웹 서비스까지 도달하는지 확인한다. 이름 해석 자체가 실패하면 VPC 연결과 레코드부터, 사설 IP는 나오지만 HTTP가 실패하면 라우팅·보안 그룹·서버 포트 순서로 범위를 좁힌다. 이 부분은 퀴즈의 복습 절차이며 개인 성공 결과는 아니다.

## 7. 검증 순서

| 대상 | 확인 내용 |
| --- | --- |
| Peering | 연결 상태, 양쪽 Route, Private IP 통신 |
| S3 | 객체 접근 권한과 의도한 공개 범위 |
| CloudFront | HTTPS 응답, Origin 제한, 캐시 동작 |
| Private DNS | VPC 연결, 이름 해석과 실제 서비스 연결 |

강사 시연 결과와 개인 실습 결과를 분리했다. 개인 Peering, CloudFront 및 Private DNS 설정·통신의 성공 여부는 추가 확인이 필요하다.

## 참고자료

- [CloudFront의 S3 Origin 접근 제한](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html)
- [Route 53 Private Hosted Zone](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/hosted-zones-private.html)
