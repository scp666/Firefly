---
title: "SQL学习笔记"
published: 2026-12-17
description: ""
image: "/uploads/2026-12/下载.webp"
tags: ["笔记"]
category: "数据库技术"
draft: false
lang: ""
---

## 主键

（1）对于关系表，有个很重要的约束，就是任意两条记录不能重复。不能重复不是指两条记录不完全相同，而是指能够通过某个字段唯一区分出不同的记录，这个字段被称为主键

（2）对主键的要求，最关键的一点是：记录一旦插入到表中，主键最好不要再修改，因为主键是用来唯一定位记录的，修改了主键，会造成一系列的影响，所以，选取主键的一个基本原则是：不使用任何业务相关的字段作为主键

（3）关系数据库实际上还允许通过多个字段唯一标识记录，即两个或更多的字段都设置为主键，这种主键被称为联合主键，但联合主键并不常用

## 外键

（1）在students表中，通过class_id的字段，可以把数据与另一张表关联起来，这种列称为外键

（2）外键并不是通过列名实现的，而是通过定义外键约束实现的：

ALTER TABLE students

ADD CONSTRAINT fk_class_id

FOREIGN KEY (class_id)

REFERENCES classes (id);

其中，外键约束的名称fk_class_id可以任意，FOREIGN KEY (class_id)指定了class_id作为外键，REFERENCES classes (id)指定了这个外键将关联到classes表的id列（即classes表的主键）

（3）要删除一个外键约束，也是通过ALTER TABLE实现的：

ALTER TABLE students

DROP FOREIGN KEY fk_class_id;

注意：删除外键约束并没有删除外键这一列。删除列是通过DROP COLUMN ...实现的

（3）通过一个表的外键关联到另一个表，我们可以定义出一对多关系，多对多关系实际上是通过两个一对多关系实现的，即通过一个中间表，关联两个一对多关系，就形成了多对多关系

（4）一对一关系是指，一个表的记录对应到另一个表的唯一一个记录

## 索引

（1）索引是关系数据库中对某一列或多个列的值进行预排序的数据结构。通过使用索引，可以让数据库系统不必扫描整个表，而是直接定位到符合条件的记录，这样就大大加快了查询速度

LTER TABLE students

ADD INDEX idx_score (score);

使用ADD INDEX idx_score (score)就创建了一个名称为idx_score，使用列score的索引。索引名称是任意的，索引如果有多列，可以在括号里依次写上

（2）在设计关系数据表的时候，看上去唯一的列因为他们具有业务含义，不宜作为主键，但是，这些列根据业务要求，又具有唯一性约束，这个时候，就可以给该列添加一个唯一索引

ALTER TABLE students

ADD UNIQUE INDEX uni_name (name);

通过UNIQUE关键字我们就添加了一个唯一索引

也可以只对某一列添加一个唯一约束而不创建唯一索引：

ALTER TABLE students

ADD CONSTRAINT uni_name UNIQUE (name);

这种情况下，name列没有索引，但仍然具有唯一性保证

## 数据查询

### 基本查询

（1）要查询数据库表的数据，我们使用如下的SQL语句：

SELECT * FROM <表名>

使用SELECT * FROM students时，SELECT是关键字，表示将要执行一个查询，*表示“所有列”，FROM表示将要从哪个表查询，本例中是students表

（2）SELECT语句其实并不要求一定要有FROM子句，不带FROM子句的SELECT语句有一个有用的用途，就是用来判断当前到数据库的连接是否有效。许多检测工具会执行一条SELECT 1;来测试数据库连接

### 条件查询



### 投影查询

### 排序

### 分页查询

### 聚合查询

### 多表查询

### 连接查询

## 修改数据

### 插入数据

### 更新数据

### 删除数据

## 使用sql语句

## 事务
