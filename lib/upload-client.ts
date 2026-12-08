export async function uploadImageFile(
  file: File
): Promise<{ url?: string; error?: string }> {
  try {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    });
    const data = (await res.json().catch(() => ({}))) as {
      url?: string;
      error?: string;
    };

    if (res.ok && data.url) {
      return { url: data.url };
    }

    if (res.status !== 500) {
      return { error: data.error || "Image upload failed." };
    }
  } catch {
    // Fall through to base64 JSON retry
  }

  try {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Unable to read selected file."));
      reader.readAsDataURL(file);
    });

    const retryRes = await fetch("/api/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: file.name,
        contentType: file.type,
        dataBase64: dataUrl,
      }),
    });

    const retryData = (await retryRes.json().catch(() => ({}))) as {
      url?: string;
      error?: string;
    };

    if (!retryRes.ok || !retryData.url) {
      return { error: retryData.error || "Failed to save uploaded image." };
    }
    return { url: retryData.url };
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : "Failed to save uploaded image.",
    };
  }
}
