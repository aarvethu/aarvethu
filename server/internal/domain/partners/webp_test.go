package partners

import (
	"encoding/binary"
	"testing"
)

func riffWebP(chunk string, payload []byte) []byte {
	buf := make([]byte, 20+len(payload))
	copy(buf[0:4], "RIFF")
	copy(buf[8:12], "WEBP")
	copy(buf[12:16], chunk)
	copy(buf[20:], payload)
	return buf
}

func TestWEBPDimensionsVP8(t *testing.T) {
	// 800×500 lossy: start code + 14-bit width/height.
	payload := make([]byte, 10)
	payload[3], payload[4], payload[5] = 0x9d, 0x01, 0x2a
	binary.LittleEndian.PutUint16(payload[6:8], 800)
	binary.LittleEndian.PutUint16(payload[8:10], 500)

	width, height, err := WEBPDimensions(riffWebP("VP8 ", payload))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if width != 800 || height != 500 {
		t.Fatalf("got %d×%d, want 800×500", width, height)
	}
}

func TestWEBPDimensionsVP8L(t *testing.T) {
	payload := make([]byte, 5)
	payload[0] = 0x2f
	binary.LittleEndian.PutUint32(payload[1:5], uint32(799)|uint32(499)<<14)

	width, height, err := WEBPDimensions(riffWebP("VP8L", payload))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if width != 800 || height != 500 {
		t.Fatalf("got %d×%d, want 800×500", width, height)
	}
}

func TestWEBPDimensionsVP8X(t *testing.T) {
	payload := make([]byte, 10)
	// 800-1=799 -> 0x31F, 500-1=499 -> 0x1F3.
	payload[4], payload[5], payload[6] = 0x1f, 0x03, 0x00
	payload[7], payload[8], payload[9] = 0xf3, 0x01, 0x00

	width, height, err := WEBPDimensions(riffWebP("VP8X", payload))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if width != 800 || height != 500 {
		t.Fatalf("got %d×%d, want 800×500", width, height)
	}
}

func TestWEBPDimensionsRejectsNonWebP(t *testing.T) {
	if _, _, err := WEBPDimensions([]byte("not an image at all!!")); err != ErrNotWEBP {
		t.Fatalf("got %v, want ErrNotWEBP", err)
	}
}

func TestWEBPDimensionsRejectsTruncated(t *testing.T) {
	if _, _, err := WEBPDimensions([]byte("RIFF")); err != ErrNotWEBP {
		t.Fatalf("got %v, want ErrNotWEBP", err)
	}
	short := riffWebP("VP8 ", []byte{0x00})
	if _, _, err := WEBPDimensions(short); err != ErrBadWEBP {
		t.Fatalf("got %v, want ErrBadWEBP", err)
	}
}
