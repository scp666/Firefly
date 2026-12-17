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

（1）SELECT查询不但可以从一张表查询数据，还可以从多张表同时查询数据。查询多张表的语法是：SELECT * FROM <表1> , <表2>

这种一次查询两个表的数据，查询的结果也是一个二维表，它是students表和classes表的“乘积”，即students表的每一行与classes表的每一行都两两拼在一起返回。结果集的列数是students表和classes表的列数之和，行数是students表和classes表的行数之积

多表查询时，要使用表名.列名这样的方式来引用列和设置别名，这样就避免了结果集的列名重复问题。但是，用表名.列名这种方式列举两个表的所有列实在是很麻烦，所以SQL还允许给表设置一个别名，让我们在投影查询中引用起来稍微简洁一点

FROM子句给表设置别名的语法是FROM <表名1> <别名1>, <表名2> <别名2>

（2）多表查询也是可以添加WHERE条件的

### 连接查询

（1）连接查询是另一种类型的多表查询。连接查询对多个表进行JOIN运算，简单地说，就是先确定一个主表作为结果集，然后，把其他表的行有选择性地“连接”在主表结果集上

（2）内连接——INNER JOIN查询的写法是：

先确定主表，仍然使用FROM <表1>的语法；

再确定需要连接的表，使用INNER JOIN <表2>的语法；

然后确定连接条件，使用ON <条件...>，这里的条件是s.class_id = c.id，表示students表的class_id列与classes表的id列相同的行需要连接；

可选：加上WHERE子句、ORDER BY等子句

使用别名不是必须的，但可以更好地简化查询语句

（3）INNER JOIN只返回同时存在于两张表的行数据
![](/uploads/2026-12/image-4.png)

RIGHT OUTER JOIN返回右表都存在的行。如果某一行仅在右表存在，那么结果集就会以NULL填充剩下的字段
![](/uploads/2026-12/image-5.png)

LEFT OUTER JOIN则返回左表都存在的行。如果我们给students表增加一行，并添加class_id=5，由于classes表并不存在id=5的行，所以，LEFT OUTER JOIN的结果会增加一行，对应的class_name是NULL
![](/uploads/2026-12/image-6.png)

FULL OUTER JOIN，它会把两张表的所有记录全部选择出来，并且，自动把对方不存在的列填充为NULL
![](/uploads/2026-12/image-7.png)

## 修改数据

### 插入数据

当我们需要向数据库表中插入一条新记录时，就必须使用INSERT语句,INSERT语句的基本语法是：

INSERT INTO <表名> (字段1, 字段2, ...) VALUES (值1, 值2, ...);

如果一个字段有默认值，那么在INSERT语句中也可以不出现

INSERT字段顺序不必和数据库表的字段顺序一致，但值的顺序必须和INSERT字段顺序一致

### 更新数据

如果要更新数据库表中的记录，我们就必须使用UPDATE语句，UPDATE语句的基本语法是：

UPDATE <表名> SET 字段1=值1, 字段2=值2, ... WHERE ...;

UPDATE语句的WHERE条件和SELECT语句的WHERE条件其实是一样的，因此完全可以一次更新多条记录

在UPDATE语句中，更新字段时可以使用表达式。例如，把所有80分以下的同学的成绩加10分：

UPDATE students SET score=score+10 WHERE score<80;

如果WHERE条件没有匹配到任何记录，UPDATE语句不会报错，也不会有任何记录被更新

最后，要特别小心的是，UPDATE语句可以没有WHERE条件，这时，整个表的所有记录都会被更新。所以，在执行UPDATE语句时要非常小心，最好先用SELECT语句来测试WHERE条件是否筛选出了期望的记录集，然后再用UPDATE更新

### 删除数据

如果要删除数据库表中的记录，我们可以使用DELETE语句，DELETE语句的基本语法是：

DELETE FROM <表名> WHERE ...;

DELETE语句的WHERE条件也是用来筛选需要删除的行，因此和UPDATE类似，DELETE语句也可以一次删除多条记录

如果WHERE条件没有匹配到任何记录，DELETE语句不会报错，也不会有任何记录被删除

最后，要特别小心的是，和UPDATE类似，不带WHERE条件的DELETE语句会删除整个表的数据

## MYSQL注意事项

（1）information_schema、mysql、performance_schema和sys是系统库，不要去改动它们，其他的是用户创建的数据库

（2）在MySQL命令行客户端输入SQL后，记得加一个;表示SQL语句结束，再回车就可以执行该SQL语句。虽然有些SQL命令不需要;也能执行，但类似SELECT等语句不加;会让MySQL客户端换行后继续等待输入。如果在图形界面或程序开发中集成SQL则不需要加;

（3）要列出所有数据库，使用命令：SHOW DATABASES;

创建一个新数据库，使用命令：

mysql> CREATE DATABASE test;

要删除一个数据库，使用命令：

mysql> DROP DATABASE test;

（4）对一个数据库进行操作时，要首先将其切换为当前数据库：

mysql> USE test;

（5）列出当前数据库的所有表，使用命令：SHOW TABLES;

要查看一个表的结构，使用命令：DESC students;

创建表的SQL语句： CREATE TABLE students;

删除表使用DROP TABLE语句： DROP TABLE students;

新增一列birth，使用： ALTER TABLE students ADD COLUMN birth VARCHAR(10) NOT NULL;

要修改birth列，例如把列名改为birthday，类型改为VARCHAR(20)： ALTER TABLE students CHANGE COLUMN birth birthday VARCHAR(20) NOT NULL;

要删除列，使用： ALTER TABLE students DROP COLUMN birthday;

## 实用sql语句：

### 插入或替换
如果我们希望插入一条新记录（INSERT），但如果记录已经存在，就先删除原记录，再插入新记录。此时，可以使用REPLACE语句，这样就不必先查询，再决定是否先删除再插入：

REPLACE INTO students (id, class_id, name, gender, score) VALUES (1, 1, '小明', 'F', 99);

若id=1的记录不存在，REPLACE语句将插入新记录，否则，当前id=1的记录将被删除，然后再插入新记录

### 插入或更新

如果我们希望插入一条新记录（INSERT），但如果记录已经存在，就更新该记录，此时，可以使用INSERT INTO ... ON DUPLICATE KEY UPDATE ...语句：

INSERT INTO students (id, class_id, name, gender, score) VALUES (1, 1, '小明', 'F', 99) ON DUPLICATE KEY UPDATE name='小明', gender='F', score=99;

若id=1的记录不存在，INSERT语句将插入新记录，否则，当前id=1的记录将被更新，更新的字段由UPDATE指定

### 插入或忽略

如果我们希望插入一条新记录（INSERT），但如果记录已经存在，就啥事也不干直接忽略，此时，可以使用INSERT IGNORE INTO ...语句：

INSERT IGNORE INTO students (id, class_id, name, gender, score) VALUES (1, 1, '小明', 'F', 99);

若id=1的记录不存在，INSERT语句将插入新记录，否则，不执行任何操作。

### 快照

如果想要对一个表进行快照，即复制一份当前表的数据到一个新表，可以结合CREATE TABLE和SELECT：

-- 对class_id=1的记录进行快照，并存储为新表students_of_class1:

CREATE TABLE students_of_class1 SELECT * FROM students WHERE class_id=1;

新创建的表结构和SELECT使用的表结构完全一致

### 写入查询结果集

如果查询结果集需要写入到表中，可以结合INSERT和SELECT，将SELECT语句的结果集直接插入到指定表中。

### 强制使用指定索引

在查询的时候，数据库系统会自动分析查询语句，并选择一个最合适的索引。但是很多时候，数据库系统的查询优化器并不一定总是能使用最优索引。如果我们知道如何选择索引，可以使用FORCE INDEX强制查询使用指定的索引。例如：

SELECT * FROM students FORCE INDEX (idx_class_id) WHERE class_id = 1 ORDER BY id DESC;

指定索引的前提是索引idx_class_id必须存在。

## 事务

把多条语句作为一个整体进行操作的功能，被称为数据库事务。数据库事务可以确保该事务范围内的所有操作都可以全部成功或者全部失败。如果事务失败，那么效果就和没有执行这些SQL一样，不会对数据库数据有任何改动

要手动把多条SQL语句作为一个事务执行，使用BEGIN开启一个事务，使用COMMIT提交一个事务，这种事务被称为显式事务，COMMIT是指提交事务，即试图把事务内的所有SQL所做的修改永久保存。如果COMMIT语句执行失败了，整个事务也会失败。有些时候，我们希望主动让事务失败，这时，可以用ROLLBACK回滚事务，整个事务会失败

对于两个并发执行的事务，如果涉及到操作同一条记录的时候，可能会发生问题。因为并发操作会带来数据的不一致性，包括脏读、不可重复读、幻读等。数据库系统提供了隔离级别来让我们有针对性地选择事务的隔离级别，避免数据不一致的问题。

SQL标准定义了4种隔离级别，分别对应可能出现的数据不一致的情况：
![隔离级别](/uploads/2026-12/image-8.png)

### Read Uncommitted

Read Uncommitted是隔离级别最低的一种事务级别。在这种隔离级别下，一个事务会读到另一个事务更新后但未提交的数据，如果另一个事务回滚，那么当前事务读到的数据就是脏数据，这就是脏读（Dirty Read）
![](/uploads/2026-12/image-9.png)

### Read Committed

在Read Committed隔离级别下，一个事务不会读到另一个事务还没有提交的数据，但可能会遇到不可重复读（Non Repeatable Read）的问题。

不可重复读是指，在一个事务内，多次读同一数据，在这个事务还没有结束时，如果另一个事务恰好修改了这个数据，那么，在第一个事务中，两次读取的数据就可能不一致
![](/uploads/2026-12/image-10.png)

### Repeatable Read

在Repeatable Read隔离级别下，一个事务可能会遇到幻读（Phantom Read）的问题。

幻读是指，在一个事务中，第一次查询某条记录，发现没有，但是，当试图更新这条不存在的记录时，竟然能成功，并且，再次读取同一条记录，它就神奇地出现了
![](/uploads/2026-12/image-11.png)

### Serializable

Serializable是最严格的隔离级别。在Serializable隔离级别下，所有事务按照次序依次执行，因此，脏读、不可重复读、幻读都不会出现。

虽然Serializable隔离级别下的事务具有最高的安全性，但是，由于事务是串行执行，所以效率会大大下降，应用程序的性能会急剧降低。如果没有特别重要的情景，一般都不会使用Serializable隔离级别。

默认隔离级别:

如果没有指定隔离级别，数据库就会使用默认的隔离级别。在MySQL中，如果使用InnoDB，默认的隔离级别是Repeatable Read。
