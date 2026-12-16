---
title: "JAVA的反射"
published: 2026-12-16
description: ""
image: ""
tags: ["笔记"]
category: "编程技术"
draft: false
lang: ""
---

class类：
（1）JVM为每个加载的class及interface创建了对应的Class实例来保存class及interface的所有信息
（2）获取一个class对应的Class实例后，就可以获取该class的所有信息
（3）通过Class实例获取class信息的方法称为反射（Reflection）

访问字段：
（1）Field.setAccessible(true)的意思是，别管这个字段是不是public，一律允许访问
（2）通过Field实例既然可以获取到指定实例的字段值，自然也可以设置字段的值。设置字段值是通过Field.set(Object, Object)实现的，其中第一个Object参数是指定的实例，第二个Object参数是待修改的值
（3）通过Class实例的方法可以获取Field实例：getField()，getFields()，getDeclaredField()，getDeclaredFields()
（4）通过Field实例可以获取字段信息：getName()，getType()，getModifiers()

调用方法：
