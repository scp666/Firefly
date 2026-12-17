---
title: "JAVA的反射"
published: 2026-12-16
description: ""
image: "/uploads/2026-12/微信图片_20230329234511.jpg"
tags: ["笔记"]
category: "编程技术"
draft: false
lang: ""
series: "JAVA"
---

## class类

（1）JVM为每个加载的class及interface创建了对应的Class实例来保存class及interface的所有信息

（2）获取一个class对应的Class实例后，就可以获取该class的所有信息

（3）通过Class实例获取class信息的方法称为反射（Reflection）

## 访问字段：

（1）Field.setAccessible(true)的意思是，别管这个字段是不是public，一律允许访问

（2）通过Field实例既然可以获取到指定实例的字段值，自然也可以设置字段的值。设置字段值是通过Field.set(Object, Object)实现的，其中第一个Object参数是指定的实例，第二个Object参数是待修改的值

（3）通过Class实例的方法可以获取Field实例：getField()，getFields()，getDeclaredField()，getDeclaredFields()

（4）通过Field实例可以获取字段信息：getName()，getType()，getModifiers()

## 调用方法：

（1）对Method实例调用invoke就相当于调用该方法，invoke的第一个参数是对象实例，即在哪个实例上调用该方法，后面的可变参数要与方法参数一致，否则将报错

（2）如果获取到的Method表示一个静态方法，调用静态方法时，由于无需指定实例对象，所以invoke方法传入的第一个参数永远为null

（3）调用非public方法时，通过Method.setAccessible(true)允许其调用

（4）使用反射调用方法时，仍然遵循多态原则：即总是调用实际类型的覆写方法（如果存在）

（5）通过Class实例的方法可以获取Method实例：getMethod()，getMethods()，getDeclaredMethod()，getDeclaredMethods()

（6）通过Method实例可以获取方法信息：getName()，getReturnType()，getParameterTypes()，getModifiers()

（7）通过Method实例可以调用某个对象的方法：Object invoke(Object instance, Object... parameters)

## 调用构造方法：

（1）Constructor对象封装了构造方法的所有信息

（2）通过Class实例的方法可以获取Constructor实例：getConstructor()，getConstructors()，getDeclaredConstructor()，getDeclaredConstructors()

（3）通过Constructor实例可以创建一个实例对象：newInstance(Object... parameters)

（4）调用非public的Constructor时，必须首先通过setAccessible(true)设置允许访问

## 获取继承关系：

（1）使用class.getSuperclass()获取父类class，Class[] getInterfaces()：获取当前类实现的所有接口

（2）当我们判断一个实例是否是某个类型时，正常情况下，使用instanceof操作符

（3）通过Class对象的isAssignableFrom()方法可以判断一个向上转型是否可以实现

## 动态代理：

（1）Java标准库提供了动态代理功能，允许在运行期动态创建一个接口的实例；动态代理是通过Proxy创建代理对象，然后将接口方法“代理”给InvocationHandler完成的

（2）class和interface的区别：可以实例化class（非abstract）；不能实例化interface

（3）在运行期动态创建一个interface实例的方法如下：1.定义一个InvocationHandler实例，它负责实现接口的方法调用；2.通过Proxy.newProxyInstance()创建interface实例，它需要3个参数：3.使用的ClassLoader，通常就是接口类的ClassLoader；4.需要实现的接口数组，至少需要传入一个接口进去；5.用来处理接口方法调用的InvocationHandler实例；6.将返回的Object强制转型为接口
