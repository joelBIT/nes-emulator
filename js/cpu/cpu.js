import { UnofficialOperations, OfficialOperations } from "./operations.js";
import { Flags } from "./flags.js";
import { Instruction, AddressMode } from "./instruction.js";
import { Register8Bits, Register16Bits } from "./registers.js";
import { ProgramCounter } from "./registers/programCounter.js";
import { StackPointer } from "./registers/stackPointer.js";
import { Accumulator } from "./registers/accumulator.js";
import { RegisterX } from "./registers/registerX.js";
import { RegisterY } from "./registers/registerY.js";
import { StatusRegister } from "./registers/statusRegister.js";

/**
 * 16-bit Address Space and 8-bit Data Space. The CPU communicates with a Bus.
 */
// Operations that take an extra cycle when indexed addressing crosses a page (writes always take the longer time)
const PAGE_CROSS_OPERATIONS = new Set(['ADC', 'AND', 'CMP', 'EOR', 'LAS', 'LAX', 'LDA', 'LDX', 'LDY', 'NOP', 'ORA', 'SBC']);

const BRANCHES = new Set(['BCC', 'BCS', 'BEQ', 'BMI', 'BNE', 'BPL', 'BVC', 'BVS']);

// Cycles left of BRK or IRQ when it is decided which vector to use
const VECTOR_CHOICE = 3;

class CPU {
  instructions = new Map();
  accumulator = new Accumulator();
  registerX = new RegisterX();
  registerY = new RegisterY();
  stackPointer = new StackPointer();
  statusRegister = new StatusRegister();
  programCounter = new ProgramCounter();

  // Helper Registers used in this specific emulator
  fetched = new Register8Bits();
  operationCode = new Register8Bits();
  absoluteAddress = new Register16Bits();
  relativeAddress = new Register16Bits();
  tempValue = new Register16Bits();
  tempLow = new Register16Bits();
  tempHigh = new Register16Bits();

  // The current number of cycles left when executing an instruction
  cycles = 0;

  interruptNMI = false;     // Is set to true when the PPU invokes the NMI on scanline 241 and dot 1.
  irqLine = false;          // Level of the IRQ line, held by the mapper until the game acknowledges it
  nmiSampled = false;       // Interrupts noticed by the last poll, taken before the next instruction
  irqSampled = false;
  instruction = null;       // Fetched instruction that has not yet been executed
  irqStarting = false;      // True during the first cycles of an IRQ sequence, before the vector is chosen
  nmiHijack = false;        // An NMI arriving early in BRK or IRQ makes them jump through the NMI vector
  latePoll = false;         // Branches that cross a page poll once more

  constructor() {
    this.createInstructions();
  }

  connectBus(bus) {
    this.bus = bus;
  }

  invokeNMI() {
    this.interruptNMI = true;
  }

  cancelNMI() {
    this.interruptNMI = this.nmiSampled = false;
  }

  setIRQLine(level) {
    this.irqLine = level;
  }

  /**
   *  Fetches an instruction's data from a location pointed to by the absolute address.
   *  Addressing mode IMP does not have anything to fetch because those operations have no operand.
   */
  fetch() {
    if (!this.instructions.get(this.operationCode.get()).addressMode.name.includes("IMP")) {
      this.fetched.set(this.read(this.absoluteAddress.get()));
    }
  }

  /**
   * One invocation of this method is one CPU cycle. An instruction is fetched on its first cycle and executed on its
   * last one, which is when a real 6502 reads or writes the data. The PPU and mapper have then moved on as far as they
   * should before the access happens.
   */
  clock() {
    if (this.cycles === 0) {
      if (this.nmiSampled) {
        this.nmiSampled = false;
        this.irqSampled = false;
        this.interruptNMI = false;
        this.nmi();
      } else if (this.irqSampled) {
        this.irqSampled = false;
        this.irqStarting = true;
        this.cycles = 7;
      } else {
        this.operationCode.set(this.read(this.programCounter.get()));
        this.programCounter.increment();
        this.instruction = this.instructions.get(this.operationCode.get());
        this.cycles = this.instruction.cycles + this.pageCrossCycles();
      }
    }

    this.cycles--;

    // Interrupts are polled on the second to last cycle. The instruction has not executed yet at that point, so CLI,
    // SEI and PLP take effect one instruction late, as on real hardware.
    // BRK and the interrupt sequences do not poll, so the first instruction of a handler always runs.
    if (this.cycles === 1 && this.instruction && this.instruction.name !== 'BRK') {
      this.pollInterrupts();
    } else if (this.cycles === 1 && this.latePoll) {
      this.latePoll = false;
      this.nmiSampled ||= this.interruptNMI;
      this.irqSampled ||= this.irqLine && this.statusRegister.getFlag(Flags.I) === 0;
    }

    if (this.cycles === VECTOR_CHOICE && (this.irqStarting || this.instruction?.name === 'BRK')) {
      this.nmiHijack = this.interruptNMI;
      if (this.irqStarting) {
        this.irqStarting = false;
        this.irq();
      }
    }

    if (this.cycles === 0 && this.instruction) {
      const instruction = this.instruction;
      this.instruction = null;

      this.statusRegister.setFlag(Flags.U);
      instruction.addressMode.operation();
      instruction.operation();      // A taken branch adds cycles here
      this.latePoll = this.cycles === 2 && BRANCHES.has(instruction.name);
      this.statusRegister.setFlag(Flags.U);

      if (instruction.name === 'RTI') {
        this.pollInterrupts();      // RTI restores the I flag early enough to affect its own poll
      }
    }
  }

  pollInterrupts() {
    this.nmiSampled = this.interruptNMI;
    this.irqSampled = this.irqLine && this.statusRegister.getFlag(Flags.I) === 0;
  }

  /**
   *  Read instructions with indexed addressing take one more cycle when the index crosses a page. This has to be known
   *  before the instruction executes. Only the operand bytes and zero page are read, which has no side effects.
   */
  pageCrossCycles() {
    const mode = this.instruction.addressMode.name.slice(-3);    // Names of bound functions start with "bound "
    if (!PAGE_CROSS_OPERATIONS.has(this.instruction.name)) {
      return 0;
    }

    const operand = this.read(this.programCounter.get());
    if (mode === 'ABX') {
      return operand + this.registerX.get() > 0xFF ? 1 : 0;
    } else if (mode === 'ABY') {
      return operand + this.registerY.get() > 0xFF ? 1 : 0;
    } else if (mode === 'IZY') {
      return this.read(operand) + this.registerY.get() > 0xFF ? 1 : 0;
    }
    return 0;
  }

  createInstructions() {
    for (const opcode in OfficialOperations) {
      OfficialOperations[opcode].forEach(operation => {
        this.instructions.set(operation.opcode, new Instruction(opcode, operation.cycles, this[opcode].bind(this),
          new AddressMode(operation.addressMode, this[operation.addressMode].bind(this))));
      });
    }

    for (const opcode in UnofficialOperations) {
      UnofficialOperations[opcode].forEach(operation => {
        this.instructions.set(operation.opcode, new Instruction(opcode, operation.cycles, this[opcode].bind(this),
          new AddressMode(operation.addressMode, this[operation.addressMode].bind(this))));
      });
    }
  }

  /*
    ====================
    | ADDRESSING MODES |
    ====================
    Instructions that use the Implied addressing mode are always one byte long because they
    have no operand. The rest of the addressing modes need an operand to specify the byte of data to operate on.
   */

  /**
   *  Address Mode: Absolute
   */
  ABS() {
    this.tempLow.set(this.read(this.programCounter.get()));
    this.programCounter.increment();

    this.tempHigh.set(this.read(this.programCounter.get()));
    this.programCounter.increment();

    this.absoluteAddress.set((this.tempHigh.get() << 8) | this.tempLow.get());

    return 0;
  }

  /**
   *  Address Mode: Indexed Absolute X
   */
  ABX() {
    let cycle = 0;
    let address = this.read(this.programCounter.get());
    this.programCounter.increment();

    const carry = (address + this.registerX.get()) & 0xFF;
    if (carry < address) {
      cycle = 1;
    }

    address |= (this.read(this.programCounter.get()) << 8);
    this.programCounter.increment();

    this.absoluteAddress.set(address + this.registerX.get());
    this.dummyRead(address, this.registerX.get());

    return cycle;
  }

  /**
   *  Address Mode: Indexed Absolute Y
   */
  ABY() {
    this.tempLow.set(this.read(this.programCounter.get()));
    this.programCounter.increment();

    this.tempHigh.set(this.read(this.programCounter.get()));
    this.programCounter.increment();

    const base = (this.tempHigh.get() << 8) | this.tempLow.get();
    this.absoluteAddress.set(base + this.registerY.get());
    this.dummyRead(base, this.registerY.get());

    return ((this.absoluteAddress.get() & 0xFF00) !== (this.tempHigh.get() << 8)) ? 1 : 0;
  }

  /**
   * Address Mode: Immediate
   */
  IMM() {
    this.absoluteAddress.set(this.programCounter.get());
    this.programCounter.increment();
    return 0;
  }

  /**
   *  Address Mode: Implied
   */
  IMP() {
    this.read(this.programCounter.get());     // The next byte is read and thrown away, this matters in I/O space
    this.fetched.set(this.accumulator.get());
    return 0;
  }

  /**
   *  Address Mode: Indirect
   */
  IND() {
    this.tempLow.set(this.read(this.programCounter.get()));
    this.programCounter.increment();

    this.tempHigh.set(this.read(this.programCounter.get()));
    this.programCounter.increment();

    this.tempValue.set((this.tempHigh.get() << 8) | this.tempLow.get());

    if (this.tempLow.get() === 0x00FF) {    // Simulate page boundary hardware bug
      this.absoluteAddress.set((this.read(this.tempValue.get() & 0xFF00) << 8) | this.read(this.tempValue.get()));
    } else {
      this.absoluteAddress.set((this.read(this.tempValue.get() + 1) << 8) | this.read(this.tempValue.get()));
    }

    return 0;
  }

  /**
   *  Address Mode: Indexed Indirect
   */
  IZX() {
    this.tempValue.set(this.read(this.programCounter.get()));
    this.programCounter.increment();

    this.tempLow.set(this.read((this.tempValue.get() + this.registerX.get()) & 0x00FF));
    this.tempHigh.set(this.read((this.tempValue.get() + this.registerX.get() + 1) & 0x00FF));

    this.absoluteAddress.set((this.tempHigh.get() << 8) | this.tempLow.get());
    return 0;
  }

  /**
   *  Address Mode: Indirect Indexed
   */
  IZY() {
    this.tempValue.set(this.read(this.programCounter.get()));
    this.programCounter.increment();

    this.tempLow.set(this.read((this.tempValue.get() & 0x00FF)));
    this.tempHigh.set(this.read((this.tempValue.get() + 1) & 0x00FF));

    const base = (this.tempHigh.get() << 8) | this.tempLow.get();
    this.absoluteAddress.set(base + this.registerY.get());
    this.dummyRead(base, this.registerY.get());

    return ((this.absoluteAddress.get() & 0xFF00) !== (this.tempHigh.get() << 8)) ? 1 : 0;
  }

  /**
   *  Address Mode: Relative
   */
  REL() {
    this.relativeAddress.set(this.read(this.programCounter.get()));
    this.programCounter.increment();
    if (this.relativeAddress.get() & 0x80) {
      this.relativeAddress.set(this.relativeAddress.get() | 0xFF00);
    }

    return 0;
  }

  /**
   *  Address Mode: Zero Page
   */
  ZP0() {
    this.absoluteAddress.set((this.read(this.programCounter.get())) & 0x00FF);
    this.programCounter.increment();

    return 0;
  }

  /**
   *  Address Mode: Indexed Zero Page X
   */
  ZPX() {
    this.absoluteAddress.set((this.read(this.programCounter.get()) + this.registerX.get()) & 0x00FF);
    this.programCounter.increment();

    return 0;
  }

  /**
   *  Address Mode: Indexed Zero Page Y
   */
  ZPY() {
    this.absoluteAddress.set((this.read(this.programCounter.get()) + this.registerY.get()) & 0x00FF);
    this.programCounter.increment();

    return 0;
  }

  /**
   *  Writes 8-bit data to a 16-bit address on the bus.
   */
  write(address, data) {
    this.bus.write(address, data);
  }

  /**
   *  Reads a 16-bit address on the bus and receives 8-bit data.
   */
  read(address) {
    return this.bus.read(address);
  }

  /**
   * The write of a read-modify-write instruction. The 6502 writes the value it read back unchanged first, and the new
   * value on the next cycle. Registers and mappers react to both.
   */
  writeModified(data) {
    this.write(this.absoluteAddress.get(), this.fetched.get());
    this.bus.write(this.absoluteAddress.get(), data, true);
  }

  /**
   * Indexed addressing adds the index to the low byte first and reads from there, before the carry has reached the high
   * byte. Instructions that only read skip this when there is no carry, as the address is then already right.
   *
   * @param base      the address before indexing
   * @param index     the value of the index register
   */
  dummyRead(base, index) {
    const name = this.instructions.get(this.operationCode.get()).name;
    const carry = (base & 0x00FF) + index > 0x00FF;
    if (name !== 'XXX' && (carry || !PAGE_CROSS_OPERATIONS.has(name))) {
      this.read((base & 0xFF00) | ((base + index) & 0x00FF));
    }
  }

  /*
    ======================
    | Interrupt handling |
    ======================
    Methods reset(), irq(), and nmi() interrupt the CPU from doing what it is currently doing. However,
    the CPU will finish the current instruction it is executing.
   */

  /**
   *  Reset interrupts are triggered when the system first starts and when the user presses the reset button.
   */
  reset() {
    this.programCounter.reset((this.read(0xFFFD) << 8) | this.read(0xFFFC));
    this.accumulator.reset();
    this.registerX.reset();
    this.registerY.reset();
    this.stackPointer.reset(0xFD);
    this.statusRegister.reset(Flags.U | Flags.I);    // A real 6502 comes out of reset with IRQs disabled
    this.fetched.set(0x00);
    this.absoluteAddress.set(0x0000);
    this.relativeAddress.set(0x0000);

    this.cycles = 8;
    this.instruction = null;
    this.irqStarting = this.nmiHijack = this.latePoll = false;
    this.irqLine = this.interruptNMI = this.nmiSampled = this.irqSampled = false;
  }

  /**
   *  Interrupt request signal - interrupts are enabled when flag I is set to 0 in the Status Register.
   *  These maskable interrupts are generated by certain memory mappers. The I flag was already checked when the line was polled.
   */
  irq() {
    this.write(0x0100 + this.stackPointer.get(), (this.programCounter.get() >> 8) & 0x00FF);
    this.stackPointer.decrement();
    this.write(0x0100 + this.stackPointer.get(), this.programCounter.get() & 0x00FF);
    this.stackPointer.decrement();

    this.statusRegister.clearFlag(Flags.B);
    this.statusRegister.setFlag(Flags.U);
    this.write(0x0100 + this.stackPointer.get(), this.statusRegister.get());
    this.statusRegister.setFlag(Flags.I);
    this.stackPointer.decrement();

    this.programCounter.set(this.readInterruptVector());
  }

  /**
   *  The vector for IRQ and BRK, or the NMI vector if an NMI has taken over the sequence.
   */
  readInterruptVector() {
    let vector = 0xFFFE;
    if (this.nmiHijack) {
      this.nmiHijack = false;
      this.interruptNMI = this.nmiSampled = false;
      vector = 0xFFFA;
    }
    return this.read(vector) | (this.read(vector + 1) << 8);
  }

  /**
   *  Non-maskable interrupt signal - may be invoked at any time, regardless of flag I. This type of interrupt is
   *  generated by the PPU when V-Blank occurs at the end of each frame.
   */
  nmi() {
    this.write(0x0100 + this.stackPointer.get(), (this.programCounter.get() >> 8) & 0x00FF);
    this.stackPointer.decrement();
    this.write(0x0100 + this.stackPointer.get(), this.programCounter.get() & 0x00FF);
    this.stackPointer.decrement();

    this.statusRegister.clearFlag(Flags.B);
    this.statusRegister.setFlag(Flags.U);
    this.write(0x0100 + this.stackPointer.get(), this.statusRegister.get());
    this.statusRegister.setFlag(Flags.I);
    this.stackPointer.decrement();

    this.absoluteAddress.set(0xFFFA);
    this.programCounter.set((this.read(0xFFFB) << 8) | this.read(0xFFFA));

    this.cycles = 7;
  }

  /*
  ====================
  |    Operations    |
  ====================
   */

  /**
   * ADC   Add memory to Accumulator with Carry. Adds three values together: the current value in the Accumulator,
   *       the byte value specified by the operand, and the Carry flag.
   */
  ADC() {
    this.fetch();
    this.addWithCarry(this.fetched.get());

    return 1;
  }

  /**
   *  Adds a value and the Carry flag to the Accumulator. A subtraction is the same as adding the inverted value.
   */
  addWithCarry(value) {
    this.tempValue.set(this.accumulator.get() + value + this.statusRegister.getFlag(Flags.C));

    this.tempValue.get() > 255 ? this.statusRegister.setFlag(Flags.C) : this.statusRegister.clearFlag(Flags.C);
    (~(this.accumulator.get() ^ value) & (this.accumulator.get() ^ this.tempValue.get())) & 0x0080 ? this.statusRegister.setFlag(Flags.V) : this.statusRegister.clearFlag(Flags.V);

    this.setAccumulator(this.tempValue.get() & 0x00FF);
  }

  setZeroAndNegative(value) {
    (value & 0xFF) === 0 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    value & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);
  }

  setAccumulator(value) {
    this.accumulator.set(value);
    this.setZeroAndNegative(value);
  }

  setCarry(value) {
    value ? this.statusRegister.setFlag(Flags.C) : this.statusRegister.clearFlag(Flags.C);
  }

  /**
   * AND   "AND" memory with Accumulator
   */
  AND() {
    this.fetch();

    this.accumulator.set(this.accumulator.get() & this.fetched.get());
    this.accumulator.get() === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.accumulator.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 1;
  }

  /**
   * ASL   Shift left one bit (Memory or Accumulator)
   */
  ASL() {
    this.fetch();

    this.tempValue.set(this.fetched.get() << 1);
    (this.tempValue.get() & 0xFF00) > 0 ? this.statusRegister.setFlag(Flags.C) : this.statusRegister.clearFlag(Flags.C);
    (this.tempValue.get() & 0x00FF) === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.tempValue.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    if (this.instructions.get(this.operationCode.get()).addressMode.name.includes("IMP")) {
      this.accumulator.set(this.tempValue.get() & 0x00FF);
    } else {
      this.writeModified(this.tempValue.get() & 0x00FF);
    }

    return 0;
  }

  /**
   * BCC   Branch on Carry Clear. Only branches if the Carry flag is not set.
   */
  BCC() {
    if (!this.statusRegister.getFlag(Flags.C)) {
      this.cycles++;
      this.absoluteAddress.set(this.programCounter.get() + this.relativeAddress.get());
      if ((this.absoluteAddress.get() & 0xFF00) !== (this.programCounter.get() & 0xFF00)) {
        this.cycles++;
      }
      this.programCounter.set(this.absoluteAddress.get());
    }

    return 0;
  }

  /**
   * BCS   Branch on Carry Set. Only branches if the Carry flag is set.
   */
  BCS() {
    if (this.statusRegister.getFlag(Flags.C)) {
      this.cycles++;
      this.absoluteAddress.set(this.programCounter.get() + this.relativeAddress.get());
      if ((this.absoluteAddress.get() & 0xFF00) !== (this.programCounter.get() & 0xFF00)) {
        this.cycles++;
      }
      this.programCounter.set(this.absoluteAddress.get());
    }

    return 0;
  }

  /**
   * BEQ   Branch on Result Zero. Only branches if the Zero flag is set.
   */
  BEQ() {
    if (this.statusRegister.getFlag(Flags.Z)) {
      this.cycles++;
      this.absoluteAddress.set(this.programCounter.get() + this.relativeAddress.get());
      if ((this.absoluteAddress.get() & 0xFF00) !== (this.programCounter.get() & 0xFF00)) {
        this.cycles++;
      }
      this.programCounter.set(this.absoluteAddress.get());
    }

    return 0;
  }

  /**
   * BIT   Test Bits in memory with accumulator
   */
  BIT() {
    this.fetch();

    this.tempValue.set(this.accumulator.get() & this.fetched.get());
    (this.tempValue.get() & 0x00FF) === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.fetched.get() & (1 << 7) ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);
    this.fetched.get() & (1 << 6) ? this.statusRegister.setFlag(Flags.V) : this.statusRegister.clearFlag(Flags.V);

    return 0;
  }

  /**
   * BMI   Branch on result minus. Only branches if the Negative flag is set.
   */
  BMI() {
    if (this.statusRegister.getFlag(Flags.N)) {
      this.cycles++;
      this.absoluteAddress.set(this.programCounter.get() + this.relativeAddress.get());
      if ((this.absoluteAddress.get() & 0xFF00) !== (this.programCounter.get() & 0xFF00)) {
        this.cycles++;
      }
      this.programCounter.set(this.absoluteAddress.get());
    }

    return 0;
  }

  /**
   * BNE   Branch on result not zero. Only branches if the Zero flag is not set.
   */
  BNE() {
    if (!this.statusRegister.getFlag(Flags.Z)) {
      this.cycles++;
      this.absoluteAddress.set(this.programCounter.get() + this.relativeAddress.get());
      if ((this.absoluteAddress.get() & 0xFF00) !== (this.programCounter.get() & 0xFF00)) {
        this.cycles++;
      }
      this.programCounter.set(this.absoluteAddress.get());
    }

    return 0;
  }

  /**
   *  BPL   Branch on result plus. Only branches if the Negative flag is not set.
   */
  BPL() {
    if (!this.statusRegister.getFlag(Flags.N)) {
      this.cycles++;
      this.absoluteAddress.set(this.programCounter.get() + this.relativeAddress.get());
      if ((this.absoluteAddress.get() & 0xFF00) !== (this.programCounter.get() & 0xFF00)) {
        this.cycles++;
      }
      this.programCounter.set(this.absoluteAddress.get());
    }

    return 0;
  }

  /**
   * BRK   Force Break. Saves the current values of the Processor Status register and Program Counter
   *       to the call stack. Transfers control to the IRQ/BRK vector.
   */
  BRK() {
    this.read(this.absoluteAddress.get());     // The padding byte is read and thrown away
    this.write(0x0100 + this.stackPointer.get(), (this.programCounter.get() >> 8) & 0x00FF);

    this.stackPointer.decrement();
    this.write(0x0100 + this.stackPointer.get(), this.programCounter.get() & 0x00FF);
    this.stackPointer.decrement();

    this.statusRegister.setFlag(Flags.B);
    this.write(0x0100 + this.stackPointer.get(), this.statusRegister.get());
    this.stackPointer.decrement();
    this.statusRegister.clearFlag(Flags.B);
    this.statusRegister.setFlag(Flags.I);

    this.programCounter.set(this.readInterruptVector());

    return 0;
  }

  /**
   * BVC   Branch on Overflow Clear. Only branches if the Overflow flag is not set.
   */
  BVC() {
    if (!this.statusRegister.getFlag(Flags.V)) {
      this.cycles++;
      this.absoluteAddress.set(this.programCounter.get() + this.relativeAddress.get());
      if ((this.absoluteAddress.get() & 0xFF00) !== (this.programCounter.get() & 0xFF00)) {
        this.cycles++;
      }
      this.programCounter.set(this.absoluteAddress.get());
    }

    return 0;
  }

  /**
   * BVS   Branch on Overflow Set. Only branches if the Overflow flag is set.
   */
  BVS() {
    if (this.statusRegister.getFlag(Flags.V)) {
      this.cycles++;
      this.absoluteAddress.set(this.programCounter.get() + this.relativeAddress.get());
      if ((this.absoluteAddress.get() & 0xFF00) !== (this.programCounter.get() & 0xFF00)) {
        this.cycles++;
      }
      this.programCounter.set(this.absoluteAddress.get());
    }

    return 0;
  }

  /**
   * CLC   Clear Carry Flag
   */
  CLC() {
    this.statusRegister.clearFlag(Flags.C);
    return 0;
  }

  /**
   * CLD   Clear Decimal Mode
   */
  CLD() {
    this.statusRegister.clearFlag(Flags.D);
    return 0;
  }

  /**
   * CLI   Clear Interrupt Disable Bit
   */
  CLI() {
    this.statusRegister.clearFlag(Flags.I);
    return 0;
  }

  /**
   * CLV   Clear Overflow Flag
   */
  CLV() {
    this.statusRegister.clearFlag(Flags.V);
    return 0;
  }

  /**
   * CMP   Compare Memory and Accumulator
   */
  CMP() {
    this.fetch();

    this.tempValue.set(this.accumulator.get() - this.fetched.get());
    this.accumulator.get() >= this.fetched.get() ? this.statusRegister.setFlag(Flags.C) : this.statusRegister.clearFlag(Flags.C);
    (this.tempValue.get() & 0x00FF) === 0x0000 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.tempValue.get() & 0x0080 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 1;
  }

  /**
   * CPX   Compare Memory and Register X
   */
  CPX() {
    this.fetch();

    this.tempValue.set(this.registerX.get() - this.fetched.get());
    this.registerX.get() >= this.fetched.get() ? this.statusRegister.setFlag(Flags.C) : this.statusRegister.clearFlag(Flags.C);
    (this.tempValue.get() & 0x00FF) === 0x0000 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.tempValue.get() & 0x0080 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 0;
  }

  /**
   * CPY   Compare Memory and Register Y
   */
  CPY() {
    this.fetch();

    this.tempValue.set(this.registerY.get() - this.fetched.get());
    this.registerY.get() >= this.fetched.get() ? this.statusRegister.setFlag(Flags.C) : this.statusRegister.clearFlag(Flags.C);
    (this.tempValue.get() & 0x00FF) === 0x0000 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.tempValue.get() & 0x0080 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 0;
  }

  /**
   * DEC   Decrement Memory by One
   */
  DEC() {
    this.fetch();

    this.tempValue.set(this.fetched.get() - 1);
    this.writeModified(this.tempValue.get() & 0x00FF);
    (this.tempValue.get() & 0x00FF) === 0x0000 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.tempValue.get() & 0x0080 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 0;
  }

  /**
   * DEX   Decrement Register X by One
   */
  DEX() {
    this.registerX.set(this.registerX.get() - 1);
    this.registerX.get() === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.registerX.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 0;
  }

  /**
   * DEY   Decrement Register Y by One
   */
  DEY() {
    this.registerY.set(this.registerY.get() - 1);
    this.registerY.get() === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.registerY.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 0;
  }

  /**
   * EOR   "Exclusive-OR" Memory with Accumulator
   */
  EOR() {
    this.fetch();

    this.accumulator.set(this.accumulator.get() ^ this.fetched.get());
    this.accumulator.get() === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.accumulator.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 1;
  }

  /**
   * INC   Increment Memory by One
   */
  INC() {
    this.fetch();

    this.tempValue.set(this.fetched.get() + 1);
    this.writeModified(this.tempValue.get() & 0x00FF);
    (this.tempValue.get() & 0x00FF) === 0x0000 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.tempValue.get() & 0x0080 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 0;
  }

  /**
   * INX   Increment Register X by One
   */
  INX() {
    this.registerX.set(this.registerX.get() + 1);
    this.registerX.get() === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.registerX.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 0;
  }

  /**
   * INY   Increment Register Y by One
   */
  INY() {
    this.registerY.set(this.registerY.get() + 1);
    this.registerY.get() === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.registerY.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 0;
  }

  /**
   * JMP   Jump to new location. Sets the Program Counter to the memory location specified by the operand.
   */
  JMP() {
    this.programCounter.set(this.absoluteAddress.get());

    return 0;
  }

  /**
   * JSR   Jump to subroutine saving return address
   */
  JSR() {
    this.programCounter.decrement();

    this.write(0x0100 + this.stackPointer.get(), (this.programCounter.get() >> 8) & 0x00FF);
    this.stackPointer.decrement();
    this.write(0x0100 + this.stackPointer.get(), this.programCounter.get() & 0x00FF);
    this.stackPointer.decrement();
    this.programCounter.set(this.absoluteAddress.get());

    return 0;
  }

  /**
   * LDA   Load Accumulator with Memory
   */
  LDA() {
    this.fetch();

    this.accumulator.set(this.fetched.get());
    this.accumulator.get() === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.accumulator.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 1;
  }

  /**
   * LDX   Load Register X with Memory
   */
  LDX() {
    this.fetch();

    this.registerX.set(this.fetched.get());
    this.registerX.get() === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.registerX.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 1;
  }

  /**
   * LDY   Load Register Y with Memory
   */
  LDY() {
    this.fetch();

    this.registerY.set(this.fetched.get());
    this.registerY.get() === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.registerY.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 1;
  }

  /**
   * LSR   Shift One Bit Right (Memory or Accumulator)
   */
  LSR() {
    this.fetch();

    this.fetched.get() & 0x0001 ? this.statusRegister.setFlag(Flags.C) : this.statusRegister.clearFlag(Flags.C);
    this.tempValue.set(this.fetched.get() >> 1);

    (this.tempValue.get() & 0x00FF) === 0x0000 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.tempValue.get() & 0x0080 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    if (this.instructions.get(this.operationCode.get()).addressMode.name.includes("IMP")) {
      this.accumulator.set(this.tempValue.get() & 0x00FF);
    } else {
      this.writeModified(this.tempValue.get() & 0x00FF);
    }

    return 0;
  }

  /**
   * NOP   No Operation
   */
  NOP() {
    switch (this.operationCode.get()) {
      case 0x1C:
      case 0x3C:
      case 0x5C:
      case 0x7C:
      case 0xDC:
      case 0xFC:
        return 1;
    }
    return 0;
  }

  /**
   * ORA   "OR" Memory with Accumulator
   */
  ORA() {
    this.fetch();
    this.accumulator.set(this.accumulator.get() | this.fetched.get());

    this.accumulator.get() === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.accumulator.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 1;
  }

  /**
   * PHA   Push Accumulator on Stack
   */
  PHA() {
    this.write(0x0100 + this.stackPointer.get(), this.accumulator.get());
    this.stackPointer.decrement();

    return 0;
  }

  /**
   * PHP   Push Processor Status on Stack
   */
  PHP() {
    this.write(0x0100 + this.stackPointer.get(), this.statusRegister.get() | Flags.B | Flags.U);

    this.statusRegister.clearFlag(Flags.B);
    this.statusRegister.clearFlag(Flags.U);
    this.stackPointer.decrement();

    return 0;
  }

  /**
   * PLA   Pull Accumulator from Stack
   */
  PLA() {
    this.stackPointer.increment();
    this.accumulator.set(this.read(0x0100 + this.stackPointer.get()));

    this.accumulator.get() === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.accumulator.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 0;
  }

  /**
   * PLP   Pull Processor Status from Stack
   */
  PLP() {
    this.stackPointer.increment();
    this.statusRegister.set(this.read(0x0100 + this.stackPointer.get()));
    this.statusRegister.clearFlag(Flags.U);
    this.statusRegister.clearFlag(Flags.B);

    return 0;
  }

  /**
   * ROL   Rotate One Bit Left (Memory or Accumulator)
   */
  ROL() {
    this.fetch();

    this.tempValue.set((this.fetched.get() << 1) | this.statusRegister.getFlag(Flags.C));
    this.tempValue.get() & 0xFF00 ? this.statusRegister.setFlag(Flags.C) : this.statusRegister.clearFlag(Flags.C);
    (this.tempValue.get() & 0x00FF) === 0x0000 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.tempValue.get() & 0x0080 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    if (this.instructions.get(this.operationCode.get()).addressMode.name.includes("IMP")) {
      this.accumulator.set(this.tempValue.get() & 0x00FF);
    } else {
      this.writeModified(this.tempValue.get() & 0x00FF);
    }

    return 0;
  }

  /**
   * ROR   Rotate One Bit Right (Memory or Accumulator)
   */
  ROR() {
    this.fetch();

    this.tempValue.set((this.statusRegister.getFlag(Flags.C) << 7) | (this.fetched.get() >> 1));
    this.fetched.get() & 0x01 ? this.statusRegister.setFlag(Flags.C) : this.statusRegister.clearFlag(Flags.C);
    (this.tempValue.get() & 0x00FF) === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.tempValue.get() & 0x0080 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    if (this.instructions.get(this.operationCode.get()).addressMode.name.includes("IMP")) {
      this.accumulator.set(this.tempValue.get() & 0x00FF);
    } else {
      this.writeModified(this.tempValue.get() & 0x00FF);
    }

    return 0;
  }

  /**
   * RTI   Return from Interrupt. Pops the topmost byte from the stack and uses it to update the
   *       Processor Status register, then pops the next two bytes from the stack and uses them to
   *       update the Program Counter.
   */
  RTI() {
    this.stackPointer.increment();

    this.statusRegister.set((this.read(0x0100 + this.stackPointer.get())));
    this.statusRegister.set(this.statusRegister.get() & ~Flags.B);
    this.statusRegister.set(this.statusRegister.get() & ~Flags.U);

    this.stackPointer.increment();
    let pc = this.read(0x0100 + this.stackPointer.get());
    this.stackPointer.increment();
    this.programCounter.set(pc | (this.read(0x0100 + this.stackPointer.get()) << 8));

    return 0;
  }

  /**
   * RTS   Return from Subroutine
   */
  RTS() {
    this.stackPointer.increment();
    this.programCounter.set(this.read(0x0100 + this.stackPointer.get()));
    this.stackPointer.increment();
    this.programCounter.set(this.programCounter.get() | this.read(0x0100 + this.stackPointer.get()) << 8);
    this.programCounter.increment();

    return 0;
  }

  /**
   * SBC   Subtract Memory from Accumulator with Borrow. Subtracts the byte value specified by the operand from
   *       the current value in the Accumulator, taking any borrow into account.
   */
  SBC() {
    this.fetch();
    this.addWithCarry(this.fetched.get() ^ 0x00FF);

    return 1;
  }

  /**
   * SEC   Set Carry Flag
   */
  SEC() {
    this.statusRegister.setFlag(Flags.C);
    return 0;
  }

  /**
   * SED   Set Decimal Mode
   */
  SED() {
    this.statusRegister.setFlag(Flags.D);
    return 0;
  }

  /**
   * SEI   Set Interrupt Disable Status
   */
  SEI() {
    this.statusRegister.setFlag(Flags.I);
    return 0;
  }

  /**
   * STA   Store Accumulator in Memory
   */
  STA() {
    this.write(this.absoluteAddress.get(), this.accumulator.get());

    return 0;
  }

  /**
   * STX   Store Register X in Memory
   */
  STX() {
    this.write(this.absoluteAddress.get(), this.registerX.get());

    return 0;
  }

  /**
   * STY   Store Register Y in Memory
   */
  STY() {
    this.write(this.absoluteAddress.get(), this.registerY.get());

    return 0;
  }

  /**
   * TAX   Transfer Accumulator to Register X
   */
  TAX() {
    this.registerX.set(this.accumulator.get());

    this.registerX.get() === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.registerX.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 0;
  }

  /**
   * TAY   Transfer Accumulator to Register Y
   */
  TAY() {
    this.registerY.set(this.accumulator.get());

    this.registerY.get() === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.registerY.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 0;
  }

  /**
   * TSX   Transfer Stack Pointer to Register X
   */
  TSX() {
    this.registerX.set(this.stackPointer.get());

    this.registerX.get() === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.registerX.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 0;
  }

  /**
   * TXA   Transfer Register X to Accumulator
   */
  TXA() {
    this.accumulator.set(this.registerX.get());

    this.accumulator.get() === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.accumulator.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 0;
  }

  /**
   * TXS   Transfer Register X to Stack Register
   */
  TXS() {
    this.stackPointer.set(this.registerX.get());
    return 0;
  }

  /**
   * TYA   Transfer Register Y to Accumulator
   */
  TYA() {
    this.accumulator.set(this.registerY.get());

    this.accumulator.get() === 0x00 ? this.statusRegister.setFlag(Flags.Z) : this.statusRegister.clearFlag(Flags.Z);
    this.accumulator.get() & 0x80 ? this.statusRegister.setFlag(Flags.N) : this.statusRegister.clearFlag(Flags.N);

    return 0;
  }

  /*
  =============================
  |   Unofficial operations   |
  =============================
   Side effects of how the 6502 decodes opcodes, mostly two official operations carried out at once. Some games and
   homebrew rely on them.
   */

  /**
   * SLO   Shift memory left, then OR it into the Accumulator
   */
  SLO() {
    this.fetch();

    const result = (this.fetched.get() << 1) & 0xFF;
    this.setCarry(this.fetched.get() & 0x80);
    this.writeModified(result);
    this.setAccumulator(this.accumulator.get() | result);

    return 0;
  }

  /**
   * RLA   Rotate memory left, then AND it into the Accumulator
   */
  RLA() {
    this.fetch();

    const result = ((this.fetched.get() << 1) | this.statusRegister.getFlag(Flags.C)) & 0xFF;
    this.setCarry(this.fetched.get() & 0x80);
    this.writeModified(result);
    this.setAccumulator(this.accumulator.get() & result);

    return 0;
  }

  /**
   * SRE   Shift memory right, then exclusive-OR it into the Accumulator
   */
  SRE() {
    this.fetch();

    const result = this.fetched.get() >> 1;
    this.setCarry(this.fetched.get() & 0x01);
    this.writeModified(result);
    this.setAccumulator(this.accumulator.get() ^ result);

    return 0;
  }

  /**
   * RRA   Rotate memory right, then add it to the Accumulator, with the bit rotated out as the carry
   */
  RRA() {
    this.fetch();

    const result = (this.statusRegister.getFlag(Flags.C) << 7) | (this.fetched.get() >> 1);
    this.setCarry(this.fetched.get() & 0x01);
    this.writeModified(result);
    this.addWithCarry(result);

    return 0;
  }

  /**
   * DCP   Decrement memory, then compare it with the Accumulator
   */
  DCP() {
    this.fetch();

    const result = (this.fetched.get() - 1) & 0xFF;
    this.writeModified(result);
    this.setCarry(this.accumulator.get() >= result);
    this.setZeroAndNegative(this.accumulator.get() - result);

    return 0;
  }

  /**
   * ISC   Increment memory, then subtract it from the Accumulator
   */
  ISC() {
    this.fetch();

    const result = (this.fetched.get() + 1) & 0xFF;
    this.writeModified(result);
    this.addWithCarry(result ^ 0xFF);

    return 0;
  }

  /**
   * SAX   Store the Accumulator AND Register X. No flags change.
   */
  SAX() {
    this.write(this.absoluteAddress.get(), this.accumulator.get() & this.registerX.get());

    return 0;
  }

  /**
   * LAX   Load both the Accumulator and Register X with Memory
   */
  LAX() {
    this.fetch();

    this.registerX.set(this.fetched.get());
    this.setAccumulator(this.fetched.get());

    return 1;
  }

  /**
   * ANC   AND, with the Negative flag copied to Carry
   */
  ANC() {
    this.fetch();

    this.setAccumulator(this.accumulator.get() & this.fetched.get());
    this.setCarry(this.accumulator.get() & 0x80);

    return 0;
  }

  /**
   * ALR   AND, then shift the Accumulator right
   */
  ALR() {
    this.fetch();

    const value = this.accumulator.get() & this.fetched.get();
    this.setCarry(value & 0x01);
    this.setAccumulator(value >> 1);

    return 0;
  }

  /**
   * ARR   AND, then rotate the Accumulator right. Carry and Overflow come from bits 6 and 5 of the result.
   */
  ARR() {
    this.fetch();

    const value = this.accumulator.get() & this.fetched.get();
    this.setAccumulator((this.statusRegister.getFlag(Flags.C) << 7) | (value >> 1));
    this.setCarry(this.accumulator.get() & 0x40);
    ((this.accumulator.get() >> 6) ^ (this.accumulator.get() >> 5)) & 0x01 ? this.statusRegister.setFlag(Flags.V) : this.statusRegister.clearFlag(Flags.V);

    return 0;
  }

  /**
   * XAA   Register X AND the operand, into the Accumulator. Unstable on real hardware, the old value of the Accumulator
   *       is left out here.
   */
  XAA() {
    this.fetch();
    this.setAccumulator(this.registerX.get() & this.fetched.get());

    return 0;
  }

  /**
   * LXA   Load the operand into the Accumulator and Register X. Unstable on real hardware.
   */
  LXA() {
    this.fetch();

    this.registerX.set(this.fetched.get());
    this.setAccumulator(this.fetched.get());

    return 0;
  }

  /**
   * AXS   Subtract the operand from (Accumulator AND Register X) without borrow, into Register X
   */
  AXS() {
    this.fetch();

    const value = this.accumulator.get() & this.registerX.get();
    this.setCarry(value >= this.fetched.get());
    this.registerX.set(value - this.fetched.get());
    this.setZeroAndNegative(this.registerX.get());

    return 0;
  }

  /**
   * LAS   Memory AND the Stack Pointer, into the Accumulator, Register X and the Stack Pointer
   */
  LAS() {
    this.fetch();

    const value = this.fetched.get() & this.stackPointer.get();
    this.stackPointer.set(value);
    this.registerX.set(value);
    this.setAccumulator(value);

    return 1;
  }

  /**
   * AHX   Store the Accumulator AND Register X, see storeAndHighByte()
   */
  AHX() {
    this.storeAndHighByte(this.accumulator.get() & this.registerX.get(), this.registerY.get());

    return 0;
  }

  /**
   * TAS   Put the Accumulator AND Register X in the Stack Pointer, then store it like AHX
   */
  TAS() {
    this.stackPointer.set(this.accumulator.get() & this.registerX.get());
    this.storeAndHighByte(this.stackPointer.get(), this.registerY.get());

    return 0;
  }

  /**
   * SHY   Store Register Y, see storeAndHighByte()
   */
  SHY() {
    this.storeAndHighByte(this.registerY.get(), this.registerX.get());

    return 0;
  }

  /**
   * SHX   Store Register X, see storeAndHighByte()
   */
  SHX() {
    this.storeAndHighByte(this.registerX.get(), this.registerY.get());

    return 0;
  }

  /**
   *  The unstable stores AND the value with the high byte of the address before indexing, plus one. When the index
   *  crosses a page, that result also replaces the high byte of the address written to.
   *
   * @param value     the value of the register being stored
   * @param index     the value of the index register used by the addressing mode
   */
  storeAndHighByte(value, index) {
    let address = this.absoluteAddress.get();
    const base = (address - index) & 0xFFFF;
    const data = value & ((base >> 8) + 1) & 0xFF;
    if ((base & 0xFF00) !== (address & 0xFF00)) {
      address = (data << 8) | (address & 0x00FF);
    }
    this.write(address, data);
  }

  /**
   * XXX   The opcodes that lock up a real 6502. They do nothing here.
   */
  XXX() {
    return 0;
  }
}

export const cpu = new CPU();
