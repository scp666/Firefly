---
title: "JAVA的注解"
published: 2026-12-16
description: ""
image: "/uploads/2026-12/153228564_p0.png"
tags: ["笔记"]
category: "编程技术"
draft: false
lang: ""
series: "JAVA"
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


（2）有一些注解可以修饰其他注解，这些注解就称为元注解

最常用的元注解是@Target，使用@Target可以定义Annotation能够被应用于源码的哪些位置：类或接口：ElementType.TYPE；字段：ElementType.FIELD；方法：ElementType.METHOD；构造方法：ElementType.CONSTRUCTOR；方法参数：ElementType.PARAMETER

@Retention定义了Annotation的生命周期：仅编译期：RetentionPolicy.SOURCE；仅class文件：RetentionPolicy.CLASS；运行期：RetentionPolicy.RUNTIME

@Repeatable这个元注解可以定义Annotation是否可重复，经过@Repeatable修饰后，在某个类型声明处，就可以添加多个@Report注解

@Inherited定义子类是否可继承父类定义的Annotation。@Inherited仅针对@Target(ElementType.TYPE)类型的annotation有效，并且仅针对class的继承，对interface的继承无效

（3）定义Annotation的步骤：第一步，用@interface定义注解；第二步，添加参数、默认值，把最常用的参数定义为value()，推荐所有参数都尽量设置默认值；第三步，用元注解配置注解，其中，必须设置@Target和@Retention，@Retention一般设置为RUNTIME，因为我们自定义的注解通常要求在运行期读取。一般情况下，不必写@Inherited和@Repeatable

## 处理注解

（1）可以在运行期通过反射读取RUNTIME类型的注解，注意千万不要漏写@Retention(RetentionPolicy.RUNTIME)，否则运行期无法读取到该注解

（2）可以通过程序处理注解来实现相应的功能：对JavaBean的属性值按规则进行检查；JUnit会自动运行@Test标记的测试方法
