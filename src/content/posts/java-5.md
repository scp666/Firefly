---
title: "JAVA的日期与时间"
published: 2026-12-20
description: ""
image: "/uploads/2026-12/下载-5.webp"
tags: ["笔记"]
category: "编程技术"
draft: false
lang: ""
---

## 基本概念

(1)日期是指某一天，它不是连续变化的，而是应该被看成离散的。

而时间有两种概念，一种是不带日期的时间，例如，12:30:59。另一种是带日期的时间，例如，2020-1-1 20:21:59，只有这种带日期的时间能唯一确定某个时刻，不带日期的时间是无法确定一个唯一时刻的。

(2)在计算机中，通常使用Locale表示一个国家或地区的日期、时间、数字、货币等格式。Locale由语言_国家的字母缩写构成，例如，zh_CN表示中文+中国，en_US表示英文+美国。语言使用小写，国家使用大写

(3)由于存在本地时间，我们需要理解时区的概念，并且必须牢记由于夏令时的存在，同一地区用GMT/UTC和城市表示的时区可能导致时间不同;计算机通过Locale来针对当地用户习惯格式化日期、时间、数字、货币等

## Date和Calendar

(1)Epoch Time是计算从1970年1月1日零点（格林威治时区／GMT+00:00）到现在所经历的秒数,因此，在计算机中，只需要存储一个整数1574208900表示某一时刻。当需要显示为某一地区的当地时间时，我们就把它格式化为一个字符串：

String displayDateTime(int n, String timezone) { ... }

要获取当前时间戳，可以使用System.currentTimeMillis()，这是Java程序获取时间戳最常用的方法

(2)我们再来看一下Java标准库提供的API。Java标准库有两套处理日期和时间的API：

一套定义在java.util这个包里面，主要包括Date、Calendar和TimeZone这几个类；

一套新的API是在Java 8引入的，定义在java.time这个包里面，主要包括LocalDateTime、ZonedDateTime、ZoneId等

(3)java.util.Date是用于表示一个日期和时间的对象，注意与java.sql.Date区分，后者用在数据库中

Date的基本用法：
![](/uploads/2026-12/image-22.png)

打印本地时区表示的日期和时间时，不同的计算机可能会有不同的结果。如果我们想要针对用户的偏好精确地控制日期和时间的格式，就可以使用SimpleDateFormat对一个Date进行转换

(4)Calendar可以用于获取并设置年、月、日、时、分、秒，它和Date比，主要多了一个可以做简单的日期和时间运算的功能

Calendar的基本用法:
![](/uploads/2026-12/image-23.png)

Calendar只有一种方式获取，即Calendar.getInstance()，而且一获取到就是当前时间。如果我们想给它设置成特定的一个日期和时间，就必须先清除所有字段: Calendar c = Calendar.getInstance();

用Calendar.getTime()可以将一个Calendar对象转换成Date对象，然后就可以用SimpleDateFormat进行格式化了

(5)Calendar和Date相比，TimeZone提供了时区转换的功能。时区用TimeZone对象表示:
![](/uploads/2026-12/image-24.png)

## LocalDateTime

(1)LocalDateTime表示一个本地日期和时间:
![](/uploads/2026-12/image-25.png)

(2)反过来，通过指定的日期和时间创建LocalDateTime可以通过of()方法:
![](/uploads/2026-12/image-26.png)

按照ISO 8601的格式，因此，将字符串转换为LocalDateTime就可以传入标准格式:LocalDateTime x = LocalDateTime.parse("xxx");

(3)如果要自定义输出的格式，或者要把一个非ISO 8601格式的字符串解析成LocalDateTime，可以使用新的DateTimeFormatter：
![](/uploads/2026-12/image-28.png)

(4)对日期和时间进行调整则使用withXxx()方法，例如：withHour(15)会把10:11:12变为15:11:12：
调整年：withYear();调整月：withMonth();调整日：withDayOfMonth();调整时：withHour();调整分：withMinute();调整秒：withSecond()

LocalDateTime还有一个通用的with()方法允许我们做更复杂的运算,要判断两个LocalDateTime的先后，可以使用isBefore()、isAfter()方法

(5)Duration表示两个时刻之间的时间间隔。另一个类似的Period表示两个日期之间的天数:
![](/uploads/2026-12/image-29.png)

## ZonedDateTime

(1)LocalDateTime总是表示本地日期和时间，要表示一个带时区的日期和时间，我们就需要ZonedDateTime

要创建一个ZonedDateTime对象，有以下几种方法，一种是通过now()方法返回当前时间(以这种方式创建的ZonedDateTime，它们时区不同，但表示的时间都是同一时刻)

另一种方式是通过给一个LocalDateTime附加一个ZoneId，就可以变成ZonedDateTime(以这种方式创建的ZonedDateTime，它的日期和时间与LocalDateTime相同，但附加的时区不同，因此是两个不同的时刻)

(2)要转换时区，首先我们需要有一个ZonedDateTime对象，然后，通过withZoneSameInstant()将关联时区转换到另一个时区，转换后日期和时间都会相应调整
![](/uploads/2026-12/image-30.png)

(3)有了ZonedDateTime，将其转换为本地时间就非常简单：

ZonedDateTime zdt = ...;

LocalDateTime ldt = zdt.toLocalDateTime();

转换为LocalDateTime时，直接丢弃了时区信息

## DateTimeFormatter

(1)

(2)

(3)

## Instant

(1)

(2)

(3)
