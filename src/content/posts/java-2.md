---
title: "JAVA的注解"
published: 2026-12-16
description: ""
image: ""
tags: ["笔记"]
category: "编程技术"
draft: false
lang: ""
---

## 使用注解：

（1）注解是放在Java源码的类、方法、字段、参数前的一种特殊“注释”，注释会被编译器直接忽略，注解则可以被编译器打包进入class文件，因此，注解是一种用作标注的“元数据”

（2）@Override：让编译器检查该方法是否正确地实现了覆写；@SuppressWarnings：告诉编译器忽略此处代码产生的警告

（3）定义一个注解时，还可以定义配置参数。配置参数可以包括：1.所有基本类型；2.String；3.枚举类型；4.基本类型、String、Class以及枚举的数组

（4）大部分注解会有一个名为value的配置参数，对此参数赋值，可以只写常量，相当于省略了value参数

## 定义注解

（1）Java语言使用@interface语法来定义注解（Annotation），它的格式如下：

  public @interface Report 
  { int type() default 0;
    String level() default "info";
    String value() default ""; }


（2）

（3）

（4）
