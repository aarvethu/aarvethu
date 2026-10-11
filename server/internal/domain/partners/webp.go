// webp.go — pure stdlib WEBP dimension parser.
//
// The partner logo upload accepts only WEBP (any ratio inside the accepted
// band). Rather than trust the client-reported dimensions, the server parses the real canvas size
// from the RIFF/WEBP container header. Supports all three WEBP encodings:
//
//	VP8  — lossy (simple) bitstream, dimensions in the 3-byte start-code header
//	VP8L — lossless, dimensions packed as two 14-bit fields
//	VP8X — extended format, 24-bit canvas width/height minus one
//
// No external dependency — the repo is zero-SDK by design.
package partners

import (
	"encoding/binary"
	"errors"
)

// ErrNotWEBP is returned when the bytes are not a RIFF/WEBP container.
var ErrNotWEBP = errors.New("partners: not a WEBP image")

// ErrBadWEBP is returned when the container is WEBP but its header is malformed
// or uses an unsupported chunk.
var ErrBadWEBP = errors.New("partners: malformed WEBP image")

// WEBPDimensions parses the canvas width and height from a WEBP file.
func WEBPDimensions(data []byte) (int, int, error) {
	if len(data) < 16 ||
		string(data[0:4]) != "RIFF" ||
		string(data[8:12]) != "WEBP" {
		return 0, 0, ErrNotWEBP
	}
	switch string(data[12:16]) {
	case "VP8 ":
		return parseVP8(data)
	case "VP8L":
		return parseVP8L(data)
	case "VP8X":
		return parseVP8X(data)
	default:
		return 0, 0, ErrBadWEBP
	}
}

// parseVP8 reads the lossy VP8 frame header: a 3-byte frame tag, the 3-byte
// start code 0x9d 0x01 0x2a, then two 16-bit little-endian values whose low 14
// bits are the width and height.
func parseVP8(data []byte) (int, int, error) {
	if len(data) < 30 {
		return 0, 0, ErrBadWEBP
	}
	if data[23] != 0x9d || data[24] != 0x01 || data[25] != 0x2a {
		return 0, 0, ErrBadWEBP
	}
	width := int(binary.LittleEndian.Uint16(data[26:28]) & 0x3fff)
	height := int(binary.LittleEndian.Uint16(data[28:30]) & 0x3fff)
	if width == 0 || height == 0 {
		return 0, 0, ErrBadWEBP
	}
	return width, height, nil
}

// parseVP8L reads the lossless VP8L header: a 0x2f signature byte followed by a
// little-endian 32-bit field holding (width-1) in the low 14 bits and
// (height-1) in the next 14 bits.
func parseVP8L(data []byte) (int, int, error) {
	if len(data) < 25 {
		return 0, 0, ErrBadWEBP
	}
	if data[20] != 0x2f {
		return 0, 0, ErrBadWEBP
	}
	bits := binary.LittleEndian.Uint32(data[21:25])
	width := int(bits&0x3fff) + 1
	height := int((bits>>14)&0x3fff) + 1
	return width, height, nil
}

// parseVP8X reads the extended-format header: one flags byte, three reserved
// bytes, then 24-bit little-endian (canvas width - 1) and (canvas height - 1).
func parseVP8X(data []byte) (int, int, error) {
	if len(data) < 30 {
		return 0, 0, ErrBadWEBP
	}
	width := uint24LE(data[24:27]) + 1
	height := uint24LE(data[27:30]) + 1
	return width, height, nil
}

func uint24LE(b []byte) int {
	return int(b[0]) | int(b[1])<<8 | int(b[2])<<16
}
