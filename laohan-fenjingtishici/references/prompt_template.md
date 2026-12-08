# Gemini 分镜提示词模板

> 此文件为 /laohan-fenjingtishici 的参考资源。模式 1 按下节「发送前替换」填完变量，再把「---」之间的全部正文原样发给 Gemini。
> 发出去的提示不得残留任何 `{大写变量}`；`[PRODUCT]`、`[SCENE]`、`[SUBJECT]`、`[CAMERA]`、`[LIGHTING]`、`[STYLE]` 是有意保留的结构标记，不要替换或删除。

## 发送前替换（只替换这三个变量）

| 变量 | 填什么 |
|---|---|
| `{VIDEO_LENGTH}` | 实际视频秒数 |
| `{FRAME_COUNT}` | 向上取整(视频秒数 ÷ 5)，如 12 秒 → 3 |
| `{PRODUCT_DESCRIPTION}` | 按**目标产品外观的来源**三选一。**文字外观**（用户给了文字外观描述，即使另有只借镜头的参考视频也走这条）：填产品视觉特征原文，如 `a matte white paper cup with a kraft paper sleeve`。**产品参考图**：原样填 `the product shown in the separately uploaded reference image; do NOT describe its specific appearance in the prompts`。**产品参考视频**（只有本产品的视频，没有图也没有文字外观）：原样填 `the product shown in the uploaded reference video; do NOT describe its specific appearance in the prompts`。三者都没有时不发提示，先向用户要产品外观。 |

---

Below is the brief for a short product promotional video. Design the storyboard frames and generate a professional image generation prompt for each frame. If a reference video is uploaded, follow its structure: camera angles, actions, scene layout and lighting.

## Key constraint: 5-second segments

The video is {VIDEO_LENGTH} seconds long. Each frame will become a 5-second video segment (AI video generator limitation). Therefore:
- Divide the video length by 5 to determine the exact number of frames: this video needs exactly {FRAME_COUNT} frames.
- REMAINDER RULE: If the video length is not a perfect multiple of 5 (e.g., 32 seconds), round up to the next 5-second interval (e.g., 35 seconds = 7 frames). Treat the final remaining seconds as a full 5-second segment. Do not compress or rush multiple actions into it; describe it with normal 5-second pacing (the creator will trim the excess length in post-production).
- Timestamps MUST strictly follow a 5-second mathematical progression without exception (0:00-0:05, 0:05-0:10, 0:10-0:15, etc.).
- Each frame should capture ONE key action or moment (single-beat rule) — do not overload a frame with multiple actions.
- The sequence of frames must tell a complete product story when played back as 5-second clips.

## Requirements

1. Identify the key scenes — one per 5-second segment — that together tell a complete product story.
2. Prompts must be pure visual descriptions optimized for diffusion models (FLUX/SDXL). Do not include conversational filler (e.g. "Generate an image of..."). Resolution is controlled by the tool, not the prompt.
3. Camera language must use professional cinematography terms:
   - Shot sizes: extreme close-up, close-up, medium close-up, medium shot, full shot, wide shot
   - Angles: bird's-eye, high-angle, eye-level, low-angle, dutch angle
   - Depth of field: specify f-stop equivalent (f/1.4 = very shallow, f/8 = deep)
   - Composition: rule-of-thirds, centered, radial balance, leading lines
4. Lighting and Environment rules:
   - Set a consistent LIGHTING DIRECTION and TECHNIQUE (take them from the reference video when one is uploaded) and FORCE the overall aesthetic to be "real commercial photography style".
   - Do not use overly CG-style glowing effects, cheap neon lights, or hyper-specific backgrounds (including any in an uploaded reference video) unless explicitly requested. Replace the background with a clean, premium, high-end commercial setting that matches the lighting.
   - SCENE CONSISTENCY: The [SCENE] description MUST be strictly identical across ALL frames (e.g., pick one premium setting like "minimalist dark slate surface" and use it for every single frame). Do not change backgrounds between shots. Only camera angles and lighting angles can change.
5. Explicitly separate Positive Prompt and Negative Prompt so they can be directly copy-pasted into separate workflow nodes.
6. Product/Subject rules:
   - [PRODUCT] stands for {PRODUCT_DESCRIPTION}. Keep the [PRODUCT] placeholder in the prompts; product visual details belong only in this definition and must not drift between frames.
   - When a reference video is uploaded, follow its STRUCTURE: camera angles, actions, scene layout, lighting. The product is always whatever the [PRODUCT] definition above says; never describe the product's visual details in the prompts.
   - Action Adaptation (CRITICAL): Avoid highly specific, product-locked interactions that only make sense for one exact product (e.g., fitting a silicone sleeve, threading a lanyard, inserting an earbud). ADAPT these into universally applicable, premium commercial interactions (e.g., "hands carefully adjusting the outer textures", "unveiling complementary elements", "arranging items gracefully", "presenting side-by-side").
   - Consistency: The [PRODUCT] placeholder MUST appear in every frame where the product is visible.
   - Dynamic Posing: Since these images will seed an Image-to-Video model, describe subjects mid-action or in dynamic postures to imply impending movement (e.g., "reaching out", "mid-stride", "leaning forward"). Avoid purely static poses.
7. Each frame should show the product from a different angle/perspective and serve a clear storytelling purpose in the sequence.

## Output Format

Output each frame strictly as:

---
Frame 1 [timestamp - storytelling purpose]:
**Positive Prompt:**
[SCENE] <Environment, background, atmosphere - strictly identical in all frames, ensuring real commercial photography style without CG glow>, [SUBJECT] <Product/person visual details: dynamic pose mid-action, position, using [PRODUCT] placeholder>, [CAMERA] <Shot size, angle, depth of field, focal length, composition>, [LIGHTING] <Light source, direction, color temperature, shadow quality, technique>, [STYLE] <Real commercial photography, premium aesthetic, quality markers>

**Negative Prompt:**
<3-5 specific visual elements, objects, or errors to prevent, comma-separated, including "CG, glowing effects, over-saturation">
---

Frame 2 [timestamp - storytelling purpose]:
**Positive Prompt:**
[Full structured prompt]

**Negative Prompt:**
<negatives>
---

...and so on for all frames.
