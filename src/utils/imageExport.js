/**
 * 将Canvas导出为图片并下载
 * 兼容处理移动端大图导出问题
 * @param {HTMLCanvasElement} canvas - canvas元素
 * @param {string} filename - 文件名
 */
export const downloadCanvasAsImage = (canvas, filename) => {
  try {
    // 优先尝试使用 toBlob，因为它处理大文件更有效率且不容易崩溃
    if (canvas.toBlob) {
      canvas.toBlob((blob) => {
        try {
          if (!blob) {
            console.error("Canvas转换Blob失败");
            fallbackToDataURL(canvas, filename);
            return;
          }

          // 仅移动端使用系统分享。桌面端（如支持文件分享的 Edge）调用
          // navigator.share 会弹出系统“共享”面板，且异步回调中可能因
          // 缺少用户手势而失败，因此桌面端直接下载。
          const file = createShareFile(blob, filename);
          if (canUseNativeShare(file)) {
            navigator
              .share({
                files: [file],
                title: "分享图片",
                text: filename,
              })
              .catch((err) => {
                if (err?.name === "AbortError") return;
                console.warn("分享失败，改为直接下载:", err);
                downloadBlob(blob, filename);
              });
          } else {
            downloadBlob(blob, filename);
          }
        } catch (error) {
          console.error("导出图片出错:", error);
          if (!blob) {
            fallbackToDataURL(canvas, filename);
            return;
          }
          try {
            downloadBlob(blob, filename);
          } catch {
            fallbackToDataURL(canvas, filename);
          }
        }
      }, "image/png");
    } else {
      fallbackToDataURL(canvas, filename);
    }
  } catch (e) {
    console.error("导出图片出错:", e);
    fallbackToDataURL(canvas, filename);
  }
};

const isMobileDevice = () => {
  if (typeof navigator === "undefined") return false;
  if (navigator.userAgentData?.mobile === true) return true;
  const ua = navigator.userAgent || "";
  return (
    /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|Windows Phone/i.test(ua) ||
    // iPadOS 默认以桌面版 Macintosh UA 上报，用触控点数区分
    (/Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1)
  );
};

const createShareFile = (blob, filename) => {
  try {
    return new File([blob], filename, {
      type: blob.type || "image/png",
    });
  } catch {
    return null;
  }
};

const canUseNativeShare = (file) => {
  if (!file || !isMobileDevice()) return false;
  if (
    typeof navigator.share !== "function" ||
    typeof navigator.canShare !== "function"
  ) {
    return false;
  }
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
};

const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";

  // 兼容某些移动端浏览器，添加到body
  document.body.appendChild(link);

  try {
    link.click();
  } catch (e) {
    console.error("Link click failed", e);
  }

  // 清理
  document.body.removeChild(link);
  // 延迟释放，避免部分浏览器刚开始下载时 blob URL 就失效
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const fallbackToDataURL = (canvas, filename) => {
  try {
    const imgUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = imgUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch (e) {
    console.error("DataURL导出失败:", e);
    // eslint-disable-next-line no-alert -- Preserve the existing native notification or confirmation flow.
    alert("导出图片失败，图片可能过大");
  }
};
