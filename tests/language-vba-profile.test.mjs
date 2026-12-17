import test from 'node:test';
import assert from 'node:assert/strict';
import {compileProject} from '../src/language/compiler.js';
import {VirtualMachine} from '../src/runtime/vm.js';

function project(code,settings={}) {
  return {name:'Profiles',startup:'Sub Main',settings,modules:[{name:'M',kind:'module',code}]};
}
async function run(code,settings,expected){
  const program=compileProject(project(code,settings));
  assert.deepEqual(program.diagnostics,[]);
  const output=[],vm=new VirtualMachine(program,{print:s=>output.push(s)});
  await vm.start();
  assert.deepEqual(output,expected);
}
test('explicit VBA6/VBA7 virtual targets and legacy VB6 conditional defaults',async()=>{
  const code=`Sub Main()
#If VBA7 And Win32 And Not Win64 And Not Mac Then
Debug.Print "VBA7"
#ElseIf VBA6 And Win32 Then
Debug.Print "VBA6"
#Else
Debug.Print "VB6"
#End If
End Sub`;
  await run(code,{},['VB6']);
  await run(code,{dialect:'vba6'},['VBA6']);
  await run(code,{dialect:'vba7',conditionalConstants:{vba7:0}},['VBA7']);
  assert.equal(compileProject(project(code,{dialect:'vba7',platform:'win64'})).valid,false);
});
test('LongPtr aliases Long throughout VBA7 declarations on the virtual 32-bit target',async()=>{
  const code=`Option Explicit
Option Private Module
Function Plus(ByVal n As LongPtr) As LongPtr
Dim added As LongPtr
added = n + 1
Plus = added
End Function
Sub Main()
Dim ptr As LongPtr
ptr = Plus(CLngPtr(41))
Debug.Print TypeName(ptr), ptr
End Sub`;
  await run(code,{dialect:'vba7'},['Long 42']);
  assert.equal(compileProject(project(code,{dialect:'vba6'})).valid,false);
  assert.equal(compileProject(project(code.replaceAll('LongPtr','LongLong'),{dialect:'vba7'})).valid,false);
});
test('PtrSafe is parsed only for VBA7; calling a Declare is denied before bridge dispatch',async()=>{
  const code=`Private Declare PtrSafe Function Demo Lib "example" () As LongPtr
Sub Main()
On Error Resume Next
Debug.Print Demo()
Debug.Print Err.Number
End Sub`;
  assert.equal(compileProject(project(code)).valid,false);
  assert.equal(compileProject(project(code,{dialect:'vba6'})).valid,false);
  const compiled=compileProject(project(code,{dialect:'vba7'}));
  assert.deepEqual(compiled.diagnostics,[]);
  assert.equal(compiled.modules.get('m').procedures.get('demo').external.ptrSafe,true);
  await run(code,{dialect:'vba7'},['70']);
});
