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

（1）很多时候，我们并不希望获得所有记录，而是根据条件选择性地获取指定条件的记录，SELECT语句可以通过WHERE条件来设定查询条件，查询结果是满足查询条件的记录。条件查询的语法就是：

SELECT * FROM <表名> WHERE <条件表达式>

（2）条件表达式可以用<条件1> AND <条件2>表达满足条件1并且满足条件2。例如，符合条件“分数在80分或以上”，并且还符合条件“男生”，把这两个条件写出来：

条件1：根据score列的数据判断：score >= 80；

条件2：根据gender列的数据判断：gender = 'M'，注意gender列存储的是字符串，需要用单引号括起来。

就可以写出WHERE条件：score >= 80 AND gender = 'M'

第二种条件是<条件1> OR <条件2>，表示满足条件1或者满足条件2。例如，把上述AND查询的两个条件改为OR，查询结果就是“分数在80分或以上”或者“男生”，满足任意之一的条件即选出该记录

第三种条件是NOT <条件>，表示“不符合该条件”的记录。例如，写一个“不是2班的学生”这个条件，可以先写出“是2班的学生”：class_id = 2，再加上NOT：NOT class_id = 2

（3）要组合三个或者更多的条件，就需要用小括号()表示如何进行条件运算。例如，编写一个复杂的条件：分数在80以下或者90以上，并且是男生

SELECT * FROM students WHERE (score < 80 OR score > 90) AND gender = 'M';

如果不加括号，条件运算按照NOT、AND、OR的优先级进行，即NOT优先级最高，其次是AND，最后是OR。加上括号可以改变优先级

（4）
![常用的条件表达式](/uploads/2026-12/image.png)

### 投影查询

（1）如果我们只希望返回某些列的数据，而不是所有列的数据，我们可以用SELECT 列1, 列2, 列3 FROM ...，让结果集仅包含指定列。这种操作称为投影查询，这样返回的结果集就只包含了我们指定的列，并且，结果集的列的顺序和原表可以不一样

（2）使用SELECT 列1, 列2, 列3 FROM ...时，还可以给每一列起个别名，这样，结果集的列名就可以与原表的列名不同。它的语法是SELECT 列1 别名1, 列2 别名2, 列3 别名3 FROM ...

（3）投影查询同样可以接WHERE条件，实现复杂的查询

### 排序

（1）正向排序ORDER BY子句：

SELECT 列名 FROM 表名 ORDER BY 列名；

     倒序向排序DESC BY子句：

SELECT 列名 FROM 表名 ORDER BY 列名 DESC

（2）可以对多列进行升序、倒序排序

（3）默认的排序规则是ASC：“升序”，即从小到大。ASC可以省略，即ORDER BY score ASC和ORDER BY score效果一样。

如果有WHERE子句，那么ORDER BY子句要放到WHERE子句后面，例如：

SELECT id, name, gender, score

FROM students

WHERE class_id = 1

ORDER BY score DESC;

### 分页查询

（1）使用SELECT查询时，如果结果集数据量很大，比如几万行数据，放在一个页面显示的话数据量太大，不如分页显示，每次显示100条，分页实际上就是从结果集中“截取”出第M~N条记录。这个查询可以通过LIMIT <N-M> OFFSET <M>子句实现

（2）分页查询的关键在于，首先要确定每页需要显示的结果数量pageSize（这里是3），然后根据当前页的索引pageIndex（从1开始），确定LIMIT和OFFSET应该设定的值：

LIMIT总是设定为pageSize；

OFFSET计算公式为pageSize * (pageIndex - 1)

这样就能正确查询出第N页的记录集

（3）OFFSET超过了查询的最大数量并不会报错，而是得到一个空的结果集

（4）OFFSET是可选的，如果只写LIMIT 15，那么相当于LIMIT 15 OFFSET 0

在MySQL中，LIMIT 15 OFFSET 30还可以简写成LIMIT 30, 15

使用LIMIT <M> OFFSET <N>分页时，随着N越来越大，查询效率也会越来越低

### 聚合查询

（1）对于统计总数、平均数这类计算，SQL提供了专门的聚合函数，使用聚合函数进行查询，就是聚合查询，它可以快速获得结果。

仍然以查询students表一共有多少条记录为例，我们可以使用SQL内置的COUNT()函数查询:

SELECT COUNT(*) 别名 FROM students;

COUNT(*)表示查询所有列的行数，要注意聚合的计算结果虽然是一个数字，但查询的结果仍然是一个二维表，只是这个二维表只有一行一列，并且列名是COUNT(*)

（2）通常，使用聚合查询时，我们应该给列名设置一个别名，便于处理结果

（3）聚合查询同样可以使用WHERE条件

（4）除了COUNT()函数外，SQL还提供了如下聚合函数：
![聚合函数](/uploads/2026-12/image-3.png)

（5）对于聚合查询，SQL还提供了“分组聚合”的功能

SELECT 列名, COUNT(*) 别名 FROM 表名 GROUP BY 列名；

### 多表查询

（1）

（2）

### 连接查询

## 修改数据

### 插入数据

### 更新数据

### 删除数据

## 使用sql语句

## 事务
