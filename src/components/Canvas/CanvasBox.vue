<template>
  <canvas ref="canvas" :width="cabinetWidth" :height="cabinetHeight"></canvas>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, watch } from 'vue';

import { IDrawBox, IStorage } from '../../models/storage.model';
import { generateBoxShades } from '../../utils/color.utils';

const props = defineProps<{
  c_width: number;
  c_height: number;
  canSelect?: boolean;
  storage?: IStorage | null;
}>();

const emit = defineEmits(['selected', 'dblselected']);

const cabinetWidth = computed(() => props.c_width);
const cabinetHeight = computed(() => props.c_height);

const canvas = ref<HTMLCanvasElement | null>(null);
const context = ref<CanvasRenderingContext2D | null>(null);

let box = {} as IDrawBox;

// Where the figure ended up on the canvas, kept from the last draw so a click can be
// told apart from one that landed on the empty space around it
const drawnBounds = ref<{ left: number; top: number; right: number; bottom: number } | null>(null);

onMounted(() => {
  if (canvas.value) {
    context.value = canvas.value.getContext('2d');
    canvas.value.addEventListener('click', handleClick);
    canvas.value.addEventListener('dblclick', handleDblClick);
    draw();
  }
});

onUnmounted(() => {
  if (canvas.value) {
    canvas.value.removeEventListener('click', handleClick);
    canvas.value.removeEventListener('dblclick', handleDblClick);
  }
});

// See CanvasCabinet: a size change clears the canvas, so it has to repaint
watch(() => [props.storage, props.c_width, props.c_height], () => {
  draw();
}, { flush: 'post' });

const draw = (bx?: IDrawBox) => {
  if (!canvas.value) return;
  const ctx = canvas.value.getContext('2d');
  if (!ctx) return;

  // Ensure canvas dimensions match calculated dimensions
  if (canvas.value.width !== cabinetWidth.value || canvas.value.height !== cabinetHeight.value) {
    canvas.value.width = cabinetWidth.value;
    canvas.value.height = cabinetHeight.value;
  }

  requestAnimationFrame(() => {
    if (!canvas.value) return;
    const ctx = canvas.value.getContext('2d');
    if (!ctx) return;

    const boxToDraw = bx || props.storage;

    if (!boxToDraw) return;
    box = boxToDraw as IDrawBox;

    ctx.clearRect(0, 0, cabinetWidth.value, cabinetHeight.value);

    // Shrunk only when it would not fit, with a margin for the outline and the lid
    const scale = Math.min(
      1,
      (cabinetWidth.value - 8) / (box.x_units * 30 + box.depth * 10),
      (cabinetHeight.value - 20) / (box.y_units * 30 + box.depth * 10)
    );
    const boxWidth = box.x_units * 30 * scale;
    const boxHeight = box.y_units * 30 * scale;
    const boxDepth = box.depth * 10 * scale;

    const lidOffset = 4; 
    
    // Calculate total dimensions including depth
    const totalWidth = boxWidth + boxDepth;
    const totalHeight = boxHeight + boxDepth;
    
    // Center the box accounting for the 3D depth
    const startX = (cabinetWidth.value - totalWidth) / 2;
    const startY = (cabinetHeight.value - totalHeight) / 2 + boxDepth;

    // The drawn figure is the front face plus the depth that leans up and to the right,
    // and a lid sits a little above and wider still
    const lidRise = box.lid ? 10 - lidOffset / 2 : 0;
    const lidSpread = box.lid ? lidOffset / 2 : 0;

    drawnBounds.value = {
      left: startX - lidSpread,
      top: startY - boxDepth - lidRise,
      right: startX + boxWidth + boxDepth + lidSpread,
      bottom: startY + boxHeight
    };

    const drawCardboardBox = () => {
      // Get colors - use custom color if provided, otherwise use default cardboard colors
      const colors = box.color 
        ? generateBoxShades(box.color)
        : { front: "#755C43", top: "#A6632C", side: "#B5835A" };

      // Draw the front side
      ctx.fillStyle = colors.front;
      ctx.fillRect(startX, startY, boxWidth, boxHeight);
      // Draw the box outline
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1;
      ctx.strokeRect(startX, startY, boxWidth, boxHeight);

      // Draw the top
      ctx.fillStyle = colors.top;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(startX + boxDepth, startY - boxDepth);
      ctx.lineTo(startX + boxWidth + boxDepth, startY - boxDepth);
      ctx.lineTo(startX + boxWidth, startY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Draw the right side
      ctx.fillStyle = colors.side;
      ctx.beginPath();
      ctx.moveTo(startX + boxWidth, startY);
      ctx.lineTo(startX + boxWidth + boxDepth, startY - boxDepth);
      ctx.lineTo(startX + boxWidth + boxDepth, startY + boxHeight - boxDepth);
      ctx.lineTo(startX + boxWidth, startY + boxHeight);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Draw the lid if boxLid is true
      if (box.lid) {
        const lidWidth = boxWidth + lidOffset;
        const lidHeight = 10;
        const lidStartX = startX - lidOffset / 2;
        const lidStartY = startY - lidHeight + lidOffset / 2;

        // Draw the front side of the lid
        ctx.fillStyle = colors.side;
        ctx.fillRect(lidStartX, lidStartY, lidWidth, lidHeight);
        // Draw the box outline
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1;
        ctx.strokeRect(lidStartX, lidStartY, lidWidth, lidHeight);

        // Draw the top of the lid
        ctx.fillStyle = colors.top;
        ctx.beginPath();
        ctx.moveTo(lidStartX, lidStartY);
        ctx.lineTo(lidStartX + boxDepth, lidStartY - boxDepth);
        ctx.lineTo(lidStartX + lidWidth + boxDepth, lidStartY - boxDepth);
        ctx.lineTo(lidStartX + lidWidth, lidStartY);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1;
        ctx.stroke();

        // Draw the right side of the lid
        ctx.fillStyle = colors.side;
        ctx.beginPath();
        ctx.moveTo(lidStartX + lidWidth, lidStartY);
        ctx.lineTo(lidStartX + lidWidth + boxDepth, lidStartY - boxDepth);
        ctx.lineTo(lidStartX + lidWidth + boxDepth, lidStartY + lidHeight - boxDepth);
        ctx.lineTo(lidStartX + lidWidth, lidStartY + lidHeight);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    };

    const drawPlasticBox = () => {
      // Get colors - use custom color if provided, otherwise use default plastic colors
      const colors = box.color 
        ? generateBoxShades(box.color)
        : { front: "#A0D0FF", top: "#8BBEE0", side: "#5C9CCC" };

      // Draw the front side
      ctx.fillStyle = colors.front;
      ctx.fillRect(startX, startY, boxWidth, boxHeight);

      // Draw the top
      ctx.fillStyle = colors.top;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(startX + boxDepth, startY - boxDepth);
      ctx.lineTo(startX + boxWidth + boxDepth, startY - boxDepth);
      ctx.lineTo(startX + boxWidth, startY);
      ctx.closePath();
      ctx.fill();

      // Draw the box outline
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Draw the right side
      ctx.fillStyle = colors.side;
      ctx.beginPath();
      ctx.moveTo(startX + boxWidth, startY);
      ctx.lineTo(startX + boxWidth + boxDepth, startY - boxDepth);
      ctx.lineTo(startX + boxWidth + boxDepth, startY + boxHeight - boxDepth);
      ctx.lineTo(startX + boxWidth, startY + boxHeight);
      ctx.closePath();
      ctx.fill();

      // Draw the box outline
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Draw the backside (transparent effect)
      ctx.globalAlpha = 0.3; // Adjust transparency
      ctx.fillStyle = colors.front;
      ctx.beginPath();
      ctx.moveTo(startX + boxDepth, startY - boxDepth);
      ctx.lineTo(startX + boxWidth + boxDepth, startY - boxDepth);
      ctx.lineTo(startX + boxWidth + boxDepth, startY + boxHeight - boxDepth);
      ctx.lineTo(startX + boxDepth, startY + boxHeight - boxDepth);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1;
      ctx.stroke();
      
      // Add the missing bottom-left ridge
      ctx.beginPath();
      ctx.moveTo(startX, startY + boxHeight);
      ctx.lineTo(startX + boxDepth, startY + boxHeight - boxDepth);
      ctx.lineTo(startX + boxDepth, startY + boxHeight - boxDepth);
      ctx.lineTo(startX, startY + boxHeight);
      ctx.closePath();
      ctx.fill();
      
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Draw the box outline
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1;
      ctx.strokeRect(startX, startY, boxWidth, boxHeight);

      // Draw the lid if boxLid is true
      if (box.lid) {
        const lidWidth = boxWidth + lidOffset;
        const lidHeight = 10;
        const lidStartX = startX - lidOffset / 2;
        const lidStartY = startY - lidHeight + lidOffset / 2;

        // Draw the front side of the lid (slightly bigger)
        ctx.fillStyle = box.color ? colors.side + "B3" : "rgba(92, 156, 204, 0.7)";
        ctx.fillRect(lidStartX, lidStartY, lidWidth, lidHeight);
        
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1;
        ctx.strokeRect(lidStartX, lidStartY, lidWidth, lidHeight);

        // Draw the top of the lid
        ctx.fillStyle = box.color ? colors.top + "B3" : "rgba(58, 136, 191, 0.7)";
        ctx.beginPath();
        ctx.moveTo(lidStartX, lidStartY);
        ctx.lineTo(lidStartX + boxDepth, lidStartY - boxDepth);
        ctx.lineTo(lidStartX + lidWidth + boxDepth, lidStartY - boxDepth);
        ctx.lineTo(lidStartX + lidWidth, lidStartY);
        ctx.closePath();
        ctx.fill();
        
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1;
        ctx.stroke();

        // Draw the right side of the lid
        ctx.fillStyle = box.color ? colors.top + "B3" : "rgba(58, 136, 191, 0.7)";
        ctx.beginPath();
        ctx.moveTo(lidStartX + lidWidth, lidStartY);
        ctx.lineTo(lidStartX + lidWidth + boxDepth, lidStartY - boxDepth);
        ctx.lineTo(lidStartX + lidWidth + boxDepth, lidStartY + lidHeight - boxDepth);
        ctx.lineTo(lidStartX + lidWidth, lidStartY + lidHeight);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = "#000";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    };

    switch(box.material) {
      case 'plastic':
        drawPlasticBox();
        break;
      case 'cardboard':
        drawCardboardBox();
        break;
    }
  });
};

// A box has no divisions to tell apart, so anywhere on the figure is the box itself
const boxIdAtPosition = (event: MouseEvent): string | null => {
  if (!canvas.value || !drawnBounds.value || !props.storage) return null;

  const rect = canvas.value.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const bounds = drawnBounds.value;

  const isOnBox = x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;

  return isOnBox ? props.storage.id : null;
};

const handleClick = (event: MouseEvent) => {
  if (props.canSelect === false) return;
  const id = boxIdAtPosition(event);
  if (id) emit('selected', id);
};

const handleDblClick = (event: MouseEvent) => {
  const id = boxIdAtPosition(event);
  if (id) emit('dblselected', id);
};

defineExpose({
  draw
});
</script>

<style scoped lang="sass">

</style>
