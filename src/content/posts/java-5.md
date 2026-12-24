---
title: "JAVA的日期与时间"
published: 2026-12-20
description: ""
image: "/uploads/2026-12/下载-5.webp"
tags: ["笔记"]
category: "编程技术"
draft: false
lang: ""
series: "JAVA"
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

(1)使用LocalDateTime或ZonedDateTime时，我们要进行格式化显示，就要使用DateTimeFormatter，DateTimeFormatter可以只创建一个实例，到处引用

(2)创建DateTimeFormatter时，我们仍然通过传入格式化字符串实现：

DateTimeFormatter formatter = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

另一种创建DateTimeFormatter的方法是，传入格式化字符串时，同时指定Locale：

DateTimeFormatter formatter = DateTimeFormatter.ofPattern("E, yyyy-MMMM-dd HH:mm", Locale.US);

(3)当我们直接调用System.out.println()对一个ZonedDateTime或者LocalDateTime实例进行打印的时候，实际上，调用的是它们的toString()方法，默认的toString()方法显示的字符串就是按照ISO 8601格式显示的，我们可以通过DateTimeFormatter预定义的几个静态变量来引用：

var ldt = LocalDateTime.now();

System.out.println(DateTimeFormatter.ISO_DATE.format(ldt));

System.out.println(DateTimeFormatter.ISO_DATE_TIME.format(ldt));

## Instant

(1)我们已经讲过，计算机存储的当前时间，本质上只是一个不断递增的整数。Java提供的System.currentTimeMillis()返回的就是以毫秒表示的当前时间戳。

这个当前时间戳在java.time中以Instant类型表示，我们用Instant.now()获取当前时间戳，效果和System.currentTimeMillis()类似：
![](/uploads/2026-12/image-31.png)

(2)既然Instant就是时间戳，那么，给它附加上一个时区，就可以创建出ZonedDateTime：

// 以指定时间戳创建Instant:

Instant ins = Instant.ofEpochSecond(1568568760);

ZonedDateTime zdt = ins.atZone(ZoneId.systemDefault());

System.out.println(zdt); // 2019-09-16T01:32:40+08:00[Asia/Shanghai]

可见，对于某一个时间戳，给它关联上指定的ZoneId，就得到了ZonedDateTime，继而可以获得了对应时区的LocalDateTime。

所以，LocalDateTime，ZoneId，Instant，ZonedDateTime和long都可以互相转换，转换的时候，只需要留意long类型以毫秒还是秒为单位即可

## 旧API转新API

如果要把旧式的Date或Calendar转换为新API对象，可以通过toInstant()方法转换为Instant对象，再继续转换为ZonedDateTime：
![](/uploads/2026-12/image-32.png)

从上面的代码还可以看到，旧的TimeZone提供了一个toZoneId()，可以把自己变成新的ZoneId

## 新API转旧API

如果要把新的ZonedDateTime转换为旧的API对象，只能借助long型时间戳做一个“中转”：
![](/uploads/2026-12/image-33.png)

从上面的代码还可以看到，新的ZoneId转换为旧的TimeZone，需要借助ZoneId.getId()返回的String完成。

## 在数据库中存储日期和时间

在数据库中，也存在几种日期和时间类型：

DATETIME：表示日期和时间；

DATE：仅表示日期；

TIME：仅表示时间；

TIMESTAMP：和DATETIME类似，但是数据库会在创建或者更新记录的时候同时修改TIMESTAMP
![](/uploads/2026-12/image-34.png)

通过存储一个long型时间戳，我们可以编写一个timestampToString()的方法，非常简单地为不同用户以不同的偏好来显示不同的本地时间：
![](/uploads/2026-12/image-35.png)
