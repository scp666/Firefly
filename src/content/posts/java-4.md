---
title: "JAVA的集合"
published: 2026-12-18
description: ""
image: "/uploads/2026-12/下载-2.webp"
tags: ["笔记"]
category: "编程技术"
draft: false
lang: ""
---

## 集合简介

在Java中，如果一个Java对象可以在内部持有若干其他Java对象，并对外提供访问接口，我们把这种Java对象称为集合

Java标准库自带的java.util包提供了集合类：Collection，它是除Map外所有其他集合类的根接口。Java的java.util包主要提供了以下三种类型的集合：

List：一种有序列表的集合，例如，按索引排列的Student的List；

Set：一种保证没有重复元素的集合，例如，所有无重复名称的Student的Set；

Map：一种通过键值（key-value）查找的映射表集合，例如，根据Student的name查找对应Student的Map

Java集合的设计有几个特点：一是实现了接口和实现类相分离，例如，有序表的接口是List，具体的实现类有ArrayList，LinkedList等，二是支持泛型，我们可以限制在一个集合中只能放入同一种数据类型的元素

Java访问集合总是通过统一的方式——迭代器（Iterator）来实现，它最明显的好处在于无需知道集合内部元素是按什么方式存储的

## 使用List

(1)List是最基础的一种集合：它是一种有序列表。List的行为和数组几乎完全相同：List内部按照放入元素的先后顺序存放，每个元素都可以通过索引确定自己的位置，List的索引和数组一样，从0开始

(2)List<E>接口几个主要的接口方法：

在末尾添加一个元素：boolean add(E e)

在指定索引添加一个元素：boolean add(int index, E e)

删除指定索引的元素：E remove(int index)

删除某个元素：boolean remove(Object e)

获取指定索引的元素：E get(int index)

获取链表大小（包含元素的个数）：int size()
![](/uploads/2026-12/image-12.png)

(3)List接口的规范。List接口允许我们添加重复的元素，即List内部的元素可以重复,List还允许添加null

(4)我们可以通过List接口提供的of()方法，根据给定元素快速创建List：

List<Integer> list = List.of(1, 2, 5);

但是List.of()方法不接受null值，如果传入null，会抛出NullPointerException异常

(5)Iterator对象知道如何遍历一个List，并且不同的List类型，返回的Iterator对象实现也是不同的，但总是具有最高的访问效率。

Iterator对象有两个方法：boolean hasNext()判断是否有下一个元素，E next()返回下一个元素。因此，使用Iterator遍历List代码如下:

List<String> list = List.of("apple", "pear", "banana");
        for (Iterator<String> it = list.iterator(); it.hasNext(); ) {             //    for (String s : list) {
                String s = it.next();                                                     System.out.println(s);
                String s = it.next();                                                      }
                System.out.println(s);
               }

实际上，只要实现了Iterable接口的集合类都可以直接用for each循环来遍历，Java编译器本身并不知道如何遍历集合对象，但它会自动把for each循环变成Iterator的调用，原因就在于Iterable接口定义了一个Iterator<E> iterator()方法，强迫集合类必须返回一个Iterator实例

(6)List和Array转换:

1.调用toArray()方法直接返回一个Object[]数组 (这种方法会丢失类型信息，所以实际应用很少)

2.给toArray(T[])传入一个类型相同的Array，List内部自动把元素复制到传入的Array

3.通过List接口定义的T[] toArray(IntFunction<T[]> generator)方法: Integer[] array = list.toArray(Integer[]::new);

4.Array变为List，通过List.of(T...)方法最简单：

Integer[] array = { 1, 2, 3 };

List<Integer> list = List.of(array);

## 编写equals方法

(1)要正确使用List的contains()、indexOf()这些方法，放入的实例必须正确覆写equals()方法，否则，放进去的实例，查找不到。我们之所以能正常放入String、Integer这些对象，是因为Java标准库定义的这些类已经正确实现了equals()方法

(2)equals()方法要求我们必须满足以下条件：

自反性（Reflexive）：对于非null的x来说，x.equals(x)必须返回true；

对称性（Symmetric）：对于非null的x和y来说，如果x.equals(y)为true，则y.equals(x)也必须为true；

传递性（Transitive）：对于非null的x、y和z来说，如果x.equals(y)为true，y.equals(z)也为true，那么x.equals(z)也必须为true；

一致性（Consistent）：对于非null的x和y来说，只要x和y状态不变，则x.equals(y)总是一致地返回true或者false；

对null的比较：即x.equals(null)永远返回false

(3)对于引用字段比较，我们使用equals()，对于基本类型字段的比较，我们使用==

(4)equals()方法的正确编写方法：

先确定实例“相等”的逻辑，即哪些字段相等，就认为实例相等；

用instanceof判断传入的待比较的Object是不是当前类型，如果是，继续比较，否则，返回false；

对引用类型用Objects.equals()比较，对基本类型直接用==比较

使用Objects.equals()比较两个引用类型是否相等的目的是省去了判断null的麻烦。两个引用类型都是null时它们也是相等的

如果不调用List的contains()、indexOf()这些方法，那么放入的元素就不需要实现equals()方法

## 使用Map

(1)使用List来实现存在效率非常低的问题，因为平均需要扫描一半的元素才能确定，而Map这种键值（key-value）映射表的数据结构，作用就是能高效通过key快速查找value（元素）

(2)Map<K, V>是一种键-值映射表，当我们调用put(K key, V value)方法时，就把key和value做了映射并放入Map。当我们调用V get(K key)时，就可以通过key获取到对应的value。如果key不存在，则返回null。和List类似，Map也是一个接口，最常用的实现类是HashMap

(3)Map中不存在重复的key，因为放入相同的key，只会把原有的key-value对应的value给替换掉,此外,在一个Map中，虽然key不能重复，但value是可以重复的

(4)对Map来说，要遍历key可以使用for each循环遍历Map实例的keySet()方法返回的Set集合，它包含不重复的key的集合

同时遍历key和value可以使用for each循环遍历Map对象的entrySet()集合，它包含每一个key-value映射

遍历Map时，不可假设输出的key是有序的！

## 编写hashCode方法

(1)

(2)

(3)

## 使用EnumMap

(1)

(2)

(3)

## 使用TreeMap

(1)

(2)

(3)

## 使用Properties
