---
title: "JAVA的集合"
published: 2026-12-18
description: ""
image: "/uploads/2026-12/下载-2.webp"
tags: ["笔记"]
category: "编程技术"
draft: false
lang: ""
series: "JAVA"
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

(1)通过key计算索引的方式就是调用key对象的hashCode()方法，它返回一个int整数。HashMap正是通过这个方法直接定位key对应的value的索引，继而直接返回value

因此，正确使用Map必须保证：

作为key的对象必须正确覆写equals()方法，相等的两个key实例调用equals()必须返回true；

作为key的对象还必须正确覆写hashCode()方法，且hashCode()方法要严格遵循以下规范：

如果两个对象相等，则两个对象的hashCode()必须相等；

如果两个对象不相等，则两个对象的hashCode()尽量不要相等

(2)在正确实现equals()的基础上，我们还需要正确实现hashCode()，即上述3个字段分别相同的实例，hashCode()返回的int必须相同

(3)编写equals()和hashCode()遵循的原则是：

equals()用到的用于比较的每一个字段，都必须在hashCode()中用于计算；equals()中没有使用到的字段，绝不可放在hashCode()中计算。

另外注意，对于放入HashMap的value对象，没有任何要求

(4)不同的key具有相同的hashCode()的情况称之为哈希冲突。在冲突的时候，一种最简单的解决办法是用List存储hashCode()相同的key-value。显然，如果冲突的概率越大，这个List就越长，Map的get()方法效率就越低(如果两个对象不相等，则两个对象的hashCode()尽量不要相等)hashCode()方法编写得越好，HashMap工作的效率就越高

## 使用EnumMap

(1)key的对象是enum类型，那么，还可以使用Java集合库提供的一种EnumMap，它在内部以一个非常紧凑的数组存储value，并且根据enum类型的key直接定位到内部数组的索引，并不需要计算hashCode()，不但效率最高，而且没有额外的空间浪费

(2)使用EnumMap的时候，根据面向抽象编程的原则，应持有Map接口

## 使用TreeMap

(1)有一种Map，它在内部会对Key进行排序，这种Map就是SortedMap。注意到SortedMap是接口，它的实现类是TreeMap,SortedMap保证遍历时以Key的顺序来进行排序(String默认按字母排序)

(2)使用TreeMap时，放入的Key必须实现Comparable接口。String、Integer这些类已经实现了Comparable接口，因此可以直接作为Key使用。作为Value的对象则没有任何要求。

如果作为Key的class没有实现Comparable接口，那么，必须在创建TreeMap时同时指定一个自定义排序算法

(3)使用TreeMap时，对Key的比较需要正确实现相等、大于和小于逻辑！

## 使用Properties

(1)Java集合库提供了一个Properties来表示一组“配置”。由于历史遗留原因，Properties内部本质上是一个Hashtable，但我们只需要用到Properties自身关于读写配置的接口

(2)用Properties读取配置文件非常简单。Java默认配置文件以.properties为扩展名，每行以key=value表示，以#课开头的是注释。以下是一个典型的配置文件：

 //setting.properties

last_open_file=/data/hello.txt

auto_save_interval=60

(3)用Properties读取配置文件，一共有三步：

1.创建Properties实例；

2.调用load()读取文件；

3.调用getProperty()获取配置

调用getProperty()获取配置时，如果key不存在，将返回null。我们还可以提供一个默认值，这样，当key不存在的时候，就返回默认值

(4)也可以从classpath读取.properties文件，因为load(InputStream)方法接收一个InputStream实例，表示一个字节流，它不一定是文件流，也可以是从jar包中读取的资源流：

Properties props = new Properties();

props.load(getClass().getResourceAsStream("/common/setting.properties"));

(5)读写Properties时，注意仅使用getProperty()和setProperty()方法，不要调用继承而来的get()和put()等方法

(6)如果通过setProperty()修改了Properties实例，可以把配置写入文件，以便下次启动时获得最新配置。写入配置文件使用store()方法：

Properties props = new Properties();

props.setProperty("url", "http://www.liaoxuefeng.com");

props.setProperty("language", "Java");

props.store(new FileOutputStream("C:\\conf\\setting.properties"), "这是写入的properties注释");

## 使用Set

(1)如果我们只需要存储不重复的key，并不需要存储映射的value，那么就可以使用Set

Set用于存储不重复的元素集合，它主要提供以下几个方法：

将元素添加进Set<E>：boolean add(E e)

将元素从Set<E>删除：boolean remove(Object e)

判断是否包含元素：boolean contains(Object e)

(2)因为放入Set的元素和Map的key类似，都要正确实现equals()和hashCode()方法，否则该元素无法正确地放入Set

(3)遍历SortedSet按照元素的排序顺序遍历，也可以自定义排序算法

## 使用Queue

(1)队列（Queue）是一种经常使用的集合。Queue实际上是实现了一个先进先出（FIFO：First In First Out）的有序表。它和List的区别在于，List可以在任意位置添加和删除元素，而Queue只有两个操作：1.把元素添加到队列末尾；2.从队列头部取出元素。

(2)Queue定义了以下几个方法：

int size()：获取队列长度；

boolean add(E)/boolean offer(E)：添加元素到队尾；

E remove()/E poll()：获取队首元素并从队列中删除；

E element()/E peek()：获取队首元素但并不从队列中删除
![操作失败时的返回值](/uploads/2026-12/image-13.png)

(3)不要把null添加到队列中，否则poll()方法返回null时，很难确定是取到了null元素还是队列为空

## 使用PriorityQueue

(1)PriorityQueue和Queue的区别在于，它的出队顺序与元素的优先级有关，对PriorityQueue调用remove()或poll()方法，返回的总是优先级最高的元素。要使用PriorityQueue，我们就必须给每个元素定义“优先级”

(2)PriorityQueue默认按元素比较的顺序排序（必须实现Comparable接口），也可以通过Comparator自定义排序算法（元素就不必实现Comparable接口）

## 使用Deque

Java集合提供了接口Deque来实现一个双端队列，它的功能是：既可以添加到队尾，也可以添加到队首；既可以从队首获取，又可以从队尾获取。
![Deque方法](/uploads/2026-12/image-14.png)

## 使用Stack

(1)Stack是这样一种数据结构：只能不断地往Stack中压入（push）元素，最后进去的必须最早弹出（pop）来

(2)在Java中，我们用Deque可以实现Stack的功能：

把元素压栈：push(E)/addFirst(E)；

把栈顶的元素“弹出”：pop()/removeFirst()；

取栈顶元素但不弹出：peek()/peekFirst()

## 使用Iterator

(1)通过Iterator对象遍历集合的模式称为迭代器,使用迭代器的好处在于，调用方总是以统一的方式遍历各种集合类型，而不必关心它们内部的存储结构

(2)如果我们自己编写了一个集合类，想要使用for each循环，只需满足以下条件：

集合类实现Iterable接口，该接口要求返回一个Iterator对象；

用Iterator对象迭代集合内部数据

这里的关键在于，集合类通过调用iterator()方法，返回一个Iterator对象，这个对象必须自己知道如何遍历该集合

(3)Java提供了标准的迭代器模型，即集合类实现java.util.Iterable接口，返回java.util.Iterator实例

## 使用Collections

Collections是JDK提供的工具类，同样位于java.util包中。它提供了一系列静态方法，能更方便地操作各种集合

### 创建空集合

对于旧版的JDK，可以使用Collections提供的一系列方法来创建空集合：

创建空List：List<T> emptyList()

创建空Map：Map<K, V> emptyMap()

创建空Set：Set<T> emptySet()

要注意到返回的空集合是不可变集合，无法向其中添加或删除元素。

新版的JDK≥9可以直接使用List.of()、Map.of()、Set.of()来创建空集合。

### 创建单元素集合

对于旧版的JDK，Collections提供了一系列方法来创建一个单元素集合：

创建一个元素的List：List<T> singletonList(T o)

创建一个元素的Map：Map<K, V> singletonMap(K key, V value)

创建一个元素的Set：Set<T> singleton(T o)

要注意到返回的单元素集合也是不可变集合，无法向其中添加或删除元素。

新版的JDK≥9可以直接使用List.of(T...)、Map.of(T...)、Set.of(T...)来创建任意个元素的集合。

### 排序

Collections可以对List进行排序。因为排序会直接修改List元素的位置，因此必须传入可变List:  Collections.sort(list);

### 洗牌

Collections提供了洗牌算法，即传入一个有序的List，可以随机打乱List内部元素的顺序，效果相当于让计算机洗牌: 

Collections.shuffle(list);

### 不可变集合

Collections还提供了一组方法把可变集合封装成不可变集合：

封装成不可变List：List<T> unmodifiableList(List<? extends T> list)

封装成不可变Set：Set<T> unmodifiableSet(Set<? extends T> set)

封装成不可变Map：Map<K, V> unmodifiableMap(Map<? extends K, ? extends V> m)

代码：List<String> immutable = Collections.unmodifiableList(mutable);
