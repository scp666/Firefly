---
title: "Maven基础"
published: 2026-12-25
description: ""
image: "/uploads/2026-12/153666394_p0_master1200.jpg"
tags: ["笔记"]
category: "编程技术"
draft: false
lang: ""
---

Maven就是是专门为Java项目打造的管理和构建工具，它的主要功能有：

提供了一套标准化的项目结构；提供了一套标准化的构建流程（编译，测试，打包，发布……）；提供了一套依赖管理机制

## 依赖管理

Maven的第一个作用就是解决依赖管理。我们声明了自己的项目需要abc，Maven会自动导入abc的jar包，再判断出abc需要xyz，又会自动导入xyz的jar包，这样，最终我们的项目会依赖abc和xyz两个jar包

![](/uploads/2026-12/image-55.png)

对于某个依赖，Maven只需要3个变量即可唯一确定某个jar包：

groupId：属于组织的名称，类似Java的包名；

artifactId：该jar包自身的名称，类似Java的类名；

version：该jar包的版本

通过上述3个变量，即可唯一确定某个jar包。Maven通过对jar包进行PGP签名确保任何一个jar包一经发布就无法修改。修改已发布jar包的唯一方法是发布一个新版本

如果我们要引用一个第三方组件，比如okhttp，如何确切地获得它的groupId、artifactId和version？方法是通过search.maven.org搜索关键字，找到对应的组件后，直接复制

在命令中，进入到pom.xml所在目录，输入以下命令：

$ mvn clean package

如果一切顺利，即可在target目录下获得编译后自动打包的jar。

## 构建流程

Maven不但有标准化的项目结构，而且还有一套标准化的构建流程，可以自动化实现编译，打包，发布，等等。

最常用的构建命令是指定phase，然后让Maven执行到指定的phase：

mvn clean （清理）

mvn clean compile （编译）

mvn clean test （运行测试）

mvn clean package （打包）

通常情况，我们总是执行phase默认绑定的goal，因此不必指定goal。

## 使用插件

使用Maven，实际上就是配置好需要使用的插件，然后通过phase调用它们
![](/uploads/2026-12/image-56.png)

如果标准插件无法满足需求，我们还可以使用自定义插件。使用自定义插件的时候，需要声明。例如，使用maven-shade-plugin可以创建一个可执行的jar，要使用这个插件，需要在pom.xml中声明它：

<configuration>
                            ...插件配置...
						</configuration>

常用的插件：

maven-shade-plugin：打包所有依赖包并生成可执行jar；

cobertura-maven-plugin：生成单元测试覆盖率报告；

findbugs-maven-plugin：对Java源码进行静态分析以找出潜在问题

## 模块管理

Maven可以有效地管理多个模块，我们只需要把每个模块当作一个独立的Maven项目，它们有各自独立的pom.xml，其中有高度相同的部分，可以提取出共同部分作为parent（可以通过<modules>编译多个模块）

## 使用mvnw

mvnw是Maven Wrapper的缩写。因为我们安装Maven时，默认情况下，系统所有项目都会使用全局安装的这个Maven版本。但是，对于某些项目来说，它可能必须使用某个特定的Maven版本，这个时候，就可以使用Maven Wrapper，它可以负责给这个特定的项目安装指定版本的Maven，而其他项目不受影响。

安装Maven Wrapper最简单的方式是在项目的根目录（即pom.xml所在的目录）下运行安装命令：

$ mvn wrapper:wrapper

它会自动使用最新版本的Maven。如果要指定使用的Maven版本，使用下面的安装命令指定版本，例如3.9.0：

$ mvn wrapper:wrapper -Dmaven=3.9.0

我们只需要把mvn命令改成mvnw就可以使用跟项目关联的Maven（在Linux或macOS下运行时需要加上./）

Maven Wrapper的另一个作用是把项目的mvnw、mvnw.cmd和.mvn提交到版本库中，可以使所有开发人员使用统一的Maven版本

