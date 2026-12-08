package com.bluchat.app.mesh

import java.nio.ByteBuffer
import java.security.MessageDigest
import java.util.BitSet
import kotlin.math.abs

/**
 * Compact 4096-bit, 3-hash Bloom filter for O(1) fast-path packet deduplication before hitting SQLCipher.
 */
class BloomFilter(
    private val bitSize: Int = 4096,
    private val hashCount: Int = 3,
) {
    private val bitSet = BitSet(bitSize)

    @Synchronized
    fun add(key: String) {
        for (index in computeIndices(key)) {
            bitSet.set(index)
        }
    }

    @Synchronized
    fun mightContain(key: String): Boolean {
        for (index in computeIndices(key)) {
            if (!bitSet.get(index)) return false
        }
        return true
    }

    @Synchronized
    fun clear() {
        bitSet.clear()
    }

    private fun computeIndices(key: String): IntArray {
        val digest = MessageDigest.getInstance("SHA-256").digest(key.toByteArray(Charsets.UTF_8))
        val buf = ByteBuffer.wrap(digest)
        val h1 = buf.int
        val h2 = buf.int
        return IntArray(hashCount) { i ->
            val combined = h1 + i * h2
            abs(combined % bitSize)
        }
    }
}
