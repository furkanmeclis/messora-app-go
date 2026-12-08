// Package imageprep makes the copy of an image that WhatsApp accepts
// (docs/LIBRARY.md "WhatsApp limits"). Nothing is ever cropped: an image is
// only rotated upright (EXIF orientation), flattened on white, scaled to
// fit and re-encoded. The original is never changed; callers send the
// prepared copy instead of it.
//
// Meta's Cloud API media reference, "Supported media types": images are
// JPEG, PNG or static WebP of at most 5 MB, "must be 8-bit, RGB or RGBA",
// and "images over 4,096 pixels on an edge are rejected", as are animated
// WebP images.
package imageprep

import (
	"bytes"
	"encoding/binary"
)

// Info is what the first bytes of an image say about it, read without
// decoding the pixels.
type Info struct {
	// Format is jpeg, png, webp or gif ("" when not recognised).
	Format        string
	Width, Height int
	// BitDepth is bits per sample (8 for most images, 16 for some PNGs,
	// 12 for rare JPEGs); 0 when unknown.
	BitDepth int
	// Color is rgb, rgba, gray, gray-alpha, palette, cmyk or ycck ("" when
	// unknown).
	Color string
	// Orientation is the EXIF orientation (1…8; 1 when absent).
	Orientation int
	// Progressive marks a progressive JPEG (decoded like any other).
	Progressive bool
	// Frames counts the frames of a GIF; Animated marks a GIF of more than
	// one frame or a WebP with the animation flag.
	Frames   int
	Animated bool
}

// Inspect reads the header of an image. A GIF's frames are counted over the
// whole data; for the other formats the first 64 KB are enough.
func Inspect(data []byte) Info {
	switch {
	case len(data) >= 3 && data[0] == 0xFF && data[1] == 0xD8 && data[2] == 0xFF:
		return inspectJPEG(data)
	case bytes.HasPrefix(data, []byte("\x89PNG\r\n\x1a\n")):
		return inspectPNG(data)
	case len(data) >= 12 && string(data[0:4]) == "RIFF" && string(data[8:12]) == "WEBP":
		return inspectWebP(data)
	case bytes.HasPrefix(data, []byte("GIF87a")) || bytes.HasPrefix(data, []byte("GIF89a")):
		return inspectGIF(data)
	}
	return Info{Orientation: 1}
}

func inspectJPEG(d []byte) Info {
	in := Info{Format: "jpeg", Orientation: 1}
	adobe := -1
	for i := 2; i+4 <= len(d); {
		if d[i] != 0xFF {
			i++
			continue
		}
		m := d[i+1]
		if m == 0xFF {
			i++
			continue
		}
		if m == 0xD8 || (m >= 0xD0 && m <= 0xD7) || m == 0x01 {
			i += 2
			continue
		}
		if m == 0xD9 || m == 0xDA { // end, or start of scan: no more headers
			break
		}
		n := int(binary.BigEndian.Uint16(d[i+2:]))
		if n < 2 || i+2+n > len(d) {
			break
		}
		seg := d[i+4 : i+2+n]
		switch {
		case m == 0xE1 && bytes.HasPrefix(seg, []byte("Exif\x00\x00")):
			if o := exifOrientation(seg[6:]); o != 0 {
				in.Orientation = o
			}
		case m == 0xEE && bytes.HasPrefix(seg, []byte("Adobe")) && len(seg) >= 12:
			adobe = int(seg[11])
		case m >= 0xC0 && m <= 0xCF && m != 0xC4 && m != 0xC8 && m != 0xCC:
			if len(seg) >= 6 {
				in.BitDepth = int(seg[0])
				in.Height = int(binary.BigEndian.Uint16(seg[1:]))
				in.Width = int(binary.BigEndian.Uint16(seg[3:]))
				switch seg[5] {
				case 1:
					in.Color = "gray"
				case 3:
					in.Color = "rgb"
				case 4:
					in.Color = "cmyk"
				}
				in.Progressive = m == 0xC2 || m == 0xC6 || m == 0xCA || m == 0xCE
			}
		}
		i += 2 + n
	}
	if in.Color == "cmyk" && adobe == 2 {
		in.Color = "ycck"
	}
	return in
}

func inspectPNG(d []byte) Info {
	in := Info{Format: "png", Orientation: 1}
	for i := 8; i+8 <= len(d); {
		n := int(binary.BigEndian.Uint32(d[i:]))
		typ := string(d[i+4 : i+8])
		if n < 0 || i+8+n > len(d) {
			break
		}
		body := d[i+8 : i+8+n]
		switch typ {
		case "IHDR":
			if len(body) >= 10 {
				in.Width = int(binary.BigEndian.Uint32(body[0:]))
				in.Height = int(binary.BigEndian.Uint32(body[4:]))
				in.BitDepth = int(body[8])
				in.Color = map[byte]string{0: "gray", 2: "rgb", 3: "palette", 4: "gray-alpha", 6: "rgba"}[body[9]]
			}
		case "eXIf":
			if o := exifOrientation(body); o != 0 {
				in.Orientation = o
			}
		case "IDAT", "IEND":
			return in
		}
		i += 12 + n
	}
	return in
}

func inspectWebP(d []byte) Info {
	in := Info{Format: "webp", Orientation: 1, BitDepth: 8, Color: "rgb"}
	for i := 12; i+8 <= len(d); {
		typ := string(d[i : i+4])
		n := int(binary.LittleEndian.Uint32(d[i+4:]))
		if n < 0 || i+8+n > len(d) {
			// A truncated head still tells the canvas of VP8X.
			n = len(d) - i - 8
		}
		body := d[i+8 : i+8+n]
		switch typ {
		case "VP8X":
			if len(body) >= 10 {
				flags := body[0]
				in.Animated = flags&0x02 != 0
				if flags&0x10 != 0 {
					in.Color = "rgba"
				}
				in.Width = 1 + int(uint32(body[4])|uint32(body[5])<<8|uint32(body[6])<<16)
				in.Height = 1 + int(uint32(body[7])|uint32(body[8])<<8|uint32(body[9])<<16)
			}
		case "VP8 ":
			if in.Width == 0 && len(body) >= 10 {
				in.Width = int(binary.LittleEndian.Uint16(body[6:]) & 0x3FFF)
				in.Height = int(binary.LittleEndian.Uint16(body[8:]) & 0x3FFF)
			}
		case "VP8L":
			if in.Width == 0 && len(body) >= 5 {
				b := binary.LittleEndian.Uint32(body[1:])
				in.Width = int(b&0x3FFF) + 1
				in.Height = int((b>>14)&0x3FFF) + 1
				if b&(1<<28) != 0 {
					in.Color = "rgba"
				}
			}
		case "EXIF":
			e := body
			if bytes.HasPrefix(e, []byte("Exif\x00\x00")) {
				e = e[6:]
			}
			if o := exifOrientation(e); o != 0 {
				in.Orientation = o
			}
		case "ANIM", "ANMF":
			in.Animated = true
		}
		i += 8 + n + n%2
	}
	return in
}

func inspectGIF(d []byte) Info {
	in := Info{Format: "gif", Orientation: 1, BitDepth: 8, Color: "palette"}
	if len(d) < 13 {
		return in
	}
	in.Width = int(binary.LittleEndian.Uint16(d[6:]))
	in.Height = int(binary.LittleEndian.Uint16(d[8:]))
	i := 13
	if d[10]&0x80 != 0 {
		i += 3 << (int(d[10]&7) + 1)
	}
	skipBlocks := func() bool {
		for i < len(d) {
			n := int(d[i])
			i++
			if n == 0 {
				return true
			}
			i += n
		}
		return false
	}
	for i < len(d) {
		switch d[i] {
		case 0x21: // extension
			i += 2
			if !skipBlocks() {
				return in
			}
		case 0x2C: // image
			in.Frames++
			if i+10 > len(d) {
				in.Animated = in.Frames > 1
				return in
			}
			flags := d[i+9]
			i += 10
			if flags&0x80 != 0 {
				i += 3 << (int(flags&7) + 1)
			}
			i++ // LZW minimum code size
			if !skipBlocks() {
				in.Animated = in.Frames > 1
				return in
			}
		default: // trailer or garbage
			in.Animated = in.Frames > 1
			return in
		}
	}
	in.Animated = in.Frames > 1
	return in
}

// exifOrientation reads tag 0x0112 of a TIFF structure (0 when absent).
func exifOrientation(t []byte) int {
	if len(t) < 8 {
		return 0
	}
	var bo binary.ByteOrder
	switch string(t[:2]) {
	case "II":
		bo = binary.LittleEndian
	case "MM":
		bo = binary.BigEndian
	default:
		return 0
	}
	off := int(bo.Uint32(t[4:]))
	if off < 8 || off+2 > len(t) {
		return 0
	}
	n := int(bo.Uint16(t[off:]))
	for k := 0; k < n; k++ {
		e := off + 2 + 12*k
		if e+12 > len(t) {
			return 0
		}
		if bo.Uint16(t[e:]) == 0x0112 {
			v := int(bo.Uint16(t[e+8:]))
			if v >= 1 && v <= 8 {
				return v
			}
			return 0
		}
	}
	return 0
}
