---
title: "JAVA的泛型"
published: 2026-12-17
description: "泛型是一种“代码模板”，可以用一套代码套用各种类型"
image: "/uploads/2026-12/153226213_p0.jpg"
tags: ["笔记"]
category: "编程技术"
draft: false
lang: ""
series: "JAVA"
---

## 使用泛型

(1)编译器看到泛型类型List<Number>就可以自动推断出后面的ArrayList<T>的泛型类型必须是ArrayList<Number>，因此，可以把代码简写为：

List<Number> list = new ArrayList<>();

(2)使用泛型时，把泛型参数<T>替换为需要的class类型，例如：ArrayList<String>，ArrayList<Number>等

(3)不指定泛型参数类型时，编译器会给出警告，且只能将<T>视为Object类型

(4)可以在接口中定义泛型类型，实现此接口的类必须实现正确的泛型类型

## 编写泛型

(1)编写泛型时，需要定义泛型类型<T>

(2)编写泛型时，需要定义泛型类型<T>

(3)泛型可以同时定义多种类型，例如Map<K, V>

## 擦拭法

(1)Java的泛型是采用擦拭法实现的

(2)擦拭法决定了泛型<T>：不能是基本类型，例如：int；不能获取带泛型类型的Class，例如：Pair<String>.class；不能判断带泛型类型的类型，例如：x instanceof Pair<String>；不能实例化T类型，例如：new T()

(3)泛型方法要防止重复定义方法，例如：public boolean equals(T obj)会因为类型为obj而保错

(4)子类可以获取父类的泛型类型<T>

## extends通配符

(1)使用类似<? extends Number>通配符作为方法参数时表示：方法内部可以调用获取Number引用的方法，例如：Number n = obj.getFirst();；方法内部无法调用传入Number引用的方法（null除外），例如：obj.setFirst(Number n)

即一句话总结：使用extends通配符表示可以读，不能写

(2)使用类似<T extends Number>定义泛型类时表示：泛型类型限定为Number以及Number的子类。

## super通配符

(1)Pair<? super Integer>表示，方法参数接受所有泛型类型为Integer或Integer父类的Pair类型

(2)使用<? super Integer>通配符作为方法参数，表示方法内部代码对于参数只能写，不能读

(3)使用extends和super通配符要遵循PECS原则,即：如果需要返回T，它是生产者（Producer），要使用extends通配符；如果需要写入T，它是消费者（Consumer），要使用super通配符

(4)无限定通配符<?>很少使用，可以用<T>替换，同时它是所有<T>类型的超类

## 泛型和反射

(1)部分反射API是泛型，例如：Class<T>，Constructor<T>

(2)可以声明带泛型的数组，但不能直接创建带泛型的数组，必须强制转型

(3)可以通过Array.newInstance(Class<T>, int)创建T[]数组，需要强制转型

(4)同时使用泛型和可变参数时需要特别小心
