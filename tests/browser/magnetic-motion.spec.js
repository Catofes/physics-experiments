import { expect, test } from "@playwright/test";

function reading(page, label) {
  return page
    .getByText(label, { exact: true })
    .locator("xpath=following-sibling::dd[1]");
}

test("静磁场公式完整显示且无需滚动", async ({ page }, testInfo) => {
  const viewport = page.viewportSize();
  if (testInfo.project.name === "mobile") {
    await page.setViewportSize({ ...viewport, width: 320 });
  }

  for (const experiment of [
    "particle-in-magnetic-field",
    "two-region-magnetic-field",
    "cyclotron",
  ]) {
    await page.goto(`/experiments/${experiment}`);
    const motion = page.locator(".magnetic-motion:visible");
    await expect(motion).toBeVisible();
    await motion.locator("details").evaluateAll((details) => {
      for (const item of details) item.open = true;
    });
    const formulas = motion.locator(".magnetic-motion-equation:visible");
    await expect(formulas.first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);

    await expect(page.locator(".katex-error")).toHaveCount(0);
    const overflowing = await formulas.evaluateAll((elements) =>
      elements
        .filter((element) => {
          const style = getComputedStyle(element);
          return (
            style.overflowX !== "visible" ||
            style.overflowY !== "visible" ||
            element.scrollWidth > element.clientWidth ||
            element.scrollHeight > element.clientHeight
          );
        })
        .map((element) => element.querySelector("annotation")?.textContent),
    );
    expect(overflowing, experiment).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("静磁场目录展示三个新演示并保留筛选", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: "静磁场", exact: true }).click();
  await expect(page.locator(".experiment-card")).toHaveCount(4);
  await page.getByRole("searchbox").fill("感光干板");
  await expect(page.locator(".experiment-card")).toHaveCount(1);
  const card = page.getByRole("link", { name: /轨迹圆动态演示/ });
  await expect
    .poll(() => card.locator("img").evaluate((img) => img.naturalWidth))
    .toBe(600);
  await card.click();
  await expect(page.locator("canvas")).toBeVisible();
  await page.reload();
  await expect(page.locator("canvas")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("link", { name: "← 实验目录" }).click();
  await expect(page.getByRole("searchbox")).toHaveValue("感光干板");
  expect(errors).toEqual([]);
});

test("精确分数比值返回 O，自定义小数比值漂移", async ({ page }) => {
  await page.goto("/experiments/two-region-magnetic-field");
  await page.getByRole("button", { name: "4/3", exact: true }).click();
  await expect(page.getByTestId("return-criterion")).toHaveText("3");
  await page.getByRole("button", { name: "8×", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "8×", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "开始", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("粒子回到 O 点", {
    timeout: 10000,
  });
  await expect(reading(page, "已走半圆")).toHaveText("左 4 / 右 3");
  await expect(page.getByTestId("orbit-time")).toHaveText("8.00");
  await expect(reading(page, "当前位置")).toHaveText("(0.00, 0.00) r₁");
  await page.getByRole("slider", { name: "自定义比值" }).fill("1.33");
  await expect(page.getByRole("status")).toContainText("沿 −y 方向漂移");
  await page.getByRole("button", { name: "快进到结果", exact: true }).click();
  await expect(reading(page, "已走半圆")).toHaveText("左 12 / 右 12");
  await expect(page.getByRole("status")).toContainText("已展示 24 个半圆");
  await page.getByText("解题思路", { exact: true }).click();
  await expect(page.locator("details .katex").first()).toBeVisible();
  await expect(page.locator(".katex-error")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "4/3", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("感光干板发射、暂停和扫描命中区间", async ({ page }) => {
  await page.goto("/experiments/particle-in-magnetic-field");
  const angle = page.getByRole("slider", { name: "圆心方位角 θ" });
  await angle.fill("270");
  await expect(reading(page, "能否命中干板")).toHaveText("打不到");
  await angle.fill("90");
  await expect(reading(page, "命中位置（相对 O′）")).toHaveText("+8.0 cm");
  await page.getByLabel("动画速度").selectOption("4");
  await page.getByRole("button", { name: "发射粒子" }).click();
  await expect(reading(page, "累计命中范围")).toHaveText(
    "[+8.0, +8.0] cm，长 0.0 cm",
  );
  await page.getByRole("button", { name: "清除命中点" }).click();
  await expect(reading(page, "累计命中范围")).toHaveText("—");

  await page.getByRole("button", { name: "扫描演示" }).click();
  await page.getByRole("button", { name: "暂停", exact: true }).click();
  const pausedAngle = await angle.inputValue();
  await page.waitForTimeout(100);
  await expect(angle).toHaveValue(pausedAngle);
  await page.getByRole("button", { name: "继续", exact: true }).click();
  await expect(reading(page, "累计命中范围")).toHaveText(
    "[-8.0, +12.0] cm，长 20.0 cm",
  );
  await page.getByText("解题思路", { exact: true }).click();
  await expect(page.locator("details .katex").first()).toBeVisible();
  await expect(page.locator(".katex-error")).toHaveCount(0);
});

test("回旋加速器视角、普通播放和高圈数引出", async ({ page }) => {
  await page.goto("/experiments/cyclotron");
  await page.getByRole("button", { name: "俯视", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "俯视", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const voltage = page.getByRole("slider", { name: "加速电压 U" });
  const field = page.getByRole("slider", { name: "磁感应强度 B" });
  const radius = page.getByRole("slider", { name: "D 型盒半径 R" });
  await voltage.fill("100");
  await field.fill("0.2");
  await radius.fill("0.3");
  await page.getByLabel("动画速度").selectOption("16");
  await page.getByRole("button", { name: "开始", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "粒子已从 D 型盒边缘引出",
  );
  const finalCount = await reading(page, "已加速次数").textContent();
  const finalTime = await reading(page, "累计回旋时间").textContent();
  await page.getByRole("button", { name: "重置", exact: true }).click();
  await expect(reading(page, "已加速次数")).toHaveText("0");
  await page.getByRole("button", { name: "直达出口" }).click();
  await expect(reading(page, "已加速次数")).toHaveText(finalCount);
  await expect(reading(page, "累计回旋时间")).toHaveText(finalTime);

  await voltage.fill("20");
  await field.fill("1");
  await radius.fill("0.9");
  await page.getByRole("button", { name: "直达出口" }).click();
  await expect(page.getByRole("status")).toContainText(
    "粒子已从 D 型盒边缘引出",
  );
  expect(
    Number(await reading(page, "已加速次数").textContent()),
  ).toBeGreaterThan(900);
  const protonPeriod = await page.getByTestId("cyclotron-period").textContent();
  await page.getByRole("button", { name: "氘核", exact: true }).click();
  await expect(reading(page, "已加速次数")).toHaveText("0");
  await expect(page.getByTestId("cyclotron-period")).not.toHaveText(
    protonPeriod,
  );
  await page.getByText("理想最大速率和动能", { exact: true }).click();
  await expect(
    page.locator("#cyclotron-ideal details[open] .katex-display").first(),
  ).toBeVisible();
  await expect(page.locator(".katex-error")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("回旋加速器 1× 过缝提速，波形游标在右侧连续滚动", async ({ page }) => {
  await page.clock.install();
  await page.goto("/experiments/cyclotron");
  await page.getByLabel("动画速度").selectOption("1");
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page
    .getByRole("button", { name: "开始", exact: true })
    .evaluate((button) => button.click());

  function parseSpeed(text) {
    const [amount, exponent] = text.replace(" m/s", "").split("×10");
    const digits = Object.fromEntries(
      [..."⁰¹²³⁴⁵⁶⁷⁸⁹"].map((digit, index) => [digit, index]),
    );
    return exponent
      ? Number(amount) *
          10 ** Number([...exponent].map((digit) => digits[digit]).join(""))
      : Number(amount);
  }

  await page.clock.runFor(48);
  expect(await reading(page, "当前位置").textContent()).toBe("窄缝");
  const first = parseSpeed(await reading(page, "当前速率").textContent());
  await page.clock.runFor(32);
  expect(await reading(page, "当前位置").textContent()).toBe("窄缝");
  const second = parseSpeed(await reading(page, "当前速率").textContent());
  expect(second).toBeGreaterThan(first);

  const cursor = page.locator("#cyclotron-ideal .voltage-cursor");
  await page.clock.runFor(3800);
  const x = Number(await cursor.getAttribute("x1"));
  await page.clock.runFor(500);
  expect(Number(await cursor.getAttribute("x1"))).toBeCloseTo(x, 5);
  expect(x).toBeGreaterThan(200);
});

test("有限过缝模式可对照相位差、首次减速与零缝宽", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/experiments/cyclotron");
  const tab = page.getByRole("tab", { name: "有限过缝时间" });
  await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("img", { name: /俯视比较/ })).toBeVisible();
  const panel = page.getByRole("tabpanel", { name: "有限过缝时间" });
  await expect(
    panel.getByRole("heading", { name: "缝隙电压方波" }),
  ).toBeVisible();
  const signal = panel.locator(".voltage-plot .signal");
  const firstFlip = (path) => Number(path.match(/H([.\d]+)V/)[1]);
  const start = Number((await signal.getAttribute("d")).match(/^M([.\d]+)/)[1]);
  const atZero = firstFlip(await signal.getAttribute("d"));
  const release = panel.getByRole("slider", { name: "释放相位" });
  await release.fill("90");
  const atNinety = firstFlip(await signal.getAttribute("d"));
  expect(atNinety - start).toBeCloseTo((atZero - start) / 2, 5);
  await release.fill("0");
  const next = page.getByRole("button", { name: "下一次进缝" });
  await next.click();
  await expect(page.getByTestId("transit-phase-slip")).toHaveText("0.0°");
  await next.click();
  await expect(page.getByTestId("transit-phase-slip")).toHaveText("62.1°");
  await expect(page.locator("circle.reference-mark")).toHaveCount(2);
  await expect(page.locator("circle.actual-mark")).toHaveCount(2);
  await page.getByRole("button", { name: "首次减速" }).click();
  await expect(page.getByTestId("transit-gain")).toContainText("第 9 次，减速");
  await expect(page.getByTestId("transit-gain")).toContainText("缝内电压翻转");

  await page.getByRole("slider", { name: "缝隙宽度" }).fill("0");
  await next.click();
  await next.click();
  await expect(page.getByTestId("transit-delay")).toHaveText("0.00 ns");
  await expect(page.getByRole("button", { name: "首次减速" })).toBeDisabled();
  await expect(page.locator("#cyclotron-transit .katex").first()).toBeVisible();
  await expect(page.locator(".katex-error")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("tab", { name: "理想模型" }).click();
  await expect(page.locator("#cyclotron-ideal canvas")).toBeVisible();
  expect(errors).toEqual([]);
});
