---
title: "JDBC编程"
published: 2026-12-28
description: ""
image: "/uploads/2026-12/153663349_p1_master1200.jpg"
tags: ["笔记"]
category: "编程技术"
draft: false
lang: ""
---

## JDBC简介

JDBC是Java DataBase Connectivity的缩写，它是Java程序访问数据库的标准接口。使用Java程序访问数据库时，Java代码并不是直接通过TCP连接去访问数据库，而是通过JDBC接口来访问，而JDBC接口则通过JDBC驱动来实现真正对数据库的访问。

使用JDBC的好处是：

1.各数据库厂商使用相同的接口，Java代码不需要针对不同数据库分别开发；

2.Java程序编译期仅依赖java.sql包，不依赖具体数据库的jar包；

3.可随时替换底层数据库，访问数据库的Java代码基本不变

## JDBC查询

DBC驱动，其实就是一个第三方jar包，我们直接添加一个Maven依赖就可以了：

<dependency>

    <groupId>mysql</groupId>

    <artifactId>mysql-connector-java</artifactId>

    <version>5.1.47</version>

    <scope>runtime</scope>

</dependency>

使用JDBC时，我们先了解什么是Connection。Connection代表一个JDBC连接，它相当于Java程序到数据库的连接（通常是TCP连接）。打开一个Connection时，需要准备URL、用户名和口令，才能成功连接到数据库。

要获取数据库连接，使用如下代码：
![](/uploads/2026-12/image-74.png)

获取到JDBC连接后，下一步我们就可以查询数据库了。查询数据库分以下几步：

第一步，通过Connection提供的createStatement()方法创建一个Statement对象，用于执行一个查询；

第二步，执行Statement对象提供的executeQuery("SELECT * FROM students")并传入SQL语句，执行查询并获得返回的结果集，使用ResultSet来引用这个结果集；

第三步，反复调用ResultSet的next()方法并读取每一行结果。

完整查询代码如下：
![](/uploads/2026-12/image-75.png)

使用PreparedStatement可以完全避免SQL注入的问题，因为PreparedStatement始终使用?作为占位符，并且把数据连同SQL本身传给数据库，这样可以保证每次传给数据库的SQL语句是相同的，只是占位符的数据不同，还能高效利用数据库本身对查询的缓存。

![](/uploads/2026-12/image-76.png)

## JDBC更新

使用JDBC执行INSERT、UPDATE和DELETE都可视为更新操作；

更新操作使用PreparedStatement的executeUpdate()进行，返回受影响的行数

要获取自增主键，不能先插入，再查询。因为两条SQL执行期间可能有别的程序也插入了同一个表。获取自增主键的正确写法是在创建PreparedStatement的时候，指定一个RETURN_GENERATED_KEYS标志位，表示JDBC驱动必须返回插入的自增主键。

## JDBC事务

要在JDBC中执行事务，本质上就是如何把多条SQL包裹在一个数据库事务中执行。JDBC的事务代码：
![](/uploads/2026-12/image-77.png)

如果要设定事务的隔离级别，可以使用如下代码：

// 设定隔离级别为READ COMMITTED:

conn.setTransactionIsolation(Connection.TRANSACTION_READ_COMMITTED);

如果没有调用上述方法，那么会使用数据库的默认隔离级别。MySQL的默认隔离级别是REPEATABLE_READ。

## JDBC批处理

在JDBC代码中，我们可以把同一个SQL但参数不同的若干次操作合并为一个batch执行。以批量插入为例，示例代码如下：
![](/uploads/2026-12/image-78.png)

使用JDBC的batch操作会大大提高执行效率，对内容相同，参数不同的SQL，要优先考虑batch操作。

## JDBC连接池

在执行JDBC的增删改查的操作时，如果每一次操作都来一次打开连接，操作，关闭连接，那么创建和销毁JDBC连接的开销就太大了。为了避免频繁地创建和销毁JDBC连接，我们可以通过连接池（Connection Pool）复用已经创建好的连接。

JDBC连接池有一个标准的接口javax.sql.DataSource，注意这个类位于Java标准库中，但仅仅是接口。要使用JDBC连接池，我们必须选择一个JDBC连接池的实现。常用的JDBC连接池有：

HikariCP;C3P0;BoneCP;Druid

以HikariCP为例，要使用JDBC连接池，先添加HikariCP的依赖如下：

com.zaxxer:HikariCP:2.7.1

紧接着，我们需要创建一个DataSource实例，这个实例就是连接池：
![](/uploads/2026-12/image-79.png)


