---
title: "用「点餐」理解 JavaScript 的异步"
published: 2026-12-24
description: "回调、Promise、async/await 看起来越来越花哨，内核其实只有一个：别傻站在柜台前等。用快餐店点餐来理解它们。"
tags: ["技术", "JavaScript"]
category: "技术"
image: "./images/cover-code.webp"
draft: true
---

很多人学 JavaScript 时，都在「异步」这里卡过壳。其实把场景换成快餐店点餐，事情一下就清楚了。

## 同步：站在柜台前等出餐

同步代码就像一家效率很低的店：你点完餐，就站在柜台前一动不动地等，饭没做好之前，后面所有人都别想点。

```js
console.log("1. 开始点餐");
const meal = cook(); // 假设做一顿饭要很久
console.log("2. 拿到餐，开吃");
```

在单线程的 JavaScript 里，如果 `cook()` 是同步的，页面就会在这段时间里彻底卡住——按钮点不动，动画也停掉。

## 回调：先拿个取餐号

异步的思路是：你点完餐，店员给你一个取餐号，你先去旁边坐着，餐好了会叫你。

```js
orderFood((err, meal) => {
  if (err) return handle(err);
  eat(meal);
});
console.log("等餐的时候，我可以先回消息");
```

这就是回调函数。问题在于，一旦流程多起来——先点餐、再取饮料、再找座位——多层回调互相嵌套，代码就会变成传说中的「回调地狱」，读起来像剥洋葱。

## Promise：一张有状态的小票

Promise 把那张取餐小票升级了：它只有三种状态——等待中、已出餐、出餐失败，而且状态一旦确定就不会再变。

```js
orderFood()
  .then((meal) => getDrink(meal))
  .then((drink) => findSeat(drink))
  .catch((err) => console.error("今天没吃上：", err));
```

链式调用的好处是，失败可以被一个 `catch` 统一接住，不用每一步都写一遍错误处理。

## async / await：让异步读起来像同步

最后是语法糖时间。`async/await` 并没有换一套新规则，只是让我们能把 Promise 写得更像普通代码：

```js
async function haveLunch() {
  try {
    const meal = await orderFood();
    const drink = await getDrink(meal);
    console.log("开饭啦：", meal, drink);
  } catch (err) {
    console.error("今天没吃上：", err);
  }
}
```

`await` 的意思是：在这个函数内部，等这张「小票」出结果再往下走；但对整个页面来说，柜台并没有被堵住，别的事情照常进行。

记住这个画面就够了：**异步不是不等待，而是不在柜台前傻等。**
