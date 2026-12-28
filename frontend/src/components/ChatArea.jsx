import { useEffect, useState } from 'react'
import Nav from './Nav'
import MessageList from './MessageList'
import ChatInput from './ChatInput'
import { useDispatch, useSelector, useStore } from 'react-redux'
import getMessages from '../features/getMessages'
import { setArtifacts, setMessages } from '../redux/messageSlice'

function ChatArea() {
  const {selectedConversation}=useSelector(state=>state.conversation)
  const dispatch=useDispatch()
  const [value,setValue] = useState("")
  const id = selectedConversation?._id
  const store = useStore()
  useEffect(()=>{
    let active = true
    dispatch(setArtifacts([]))
    dispatch(setMessages([]))
    if (id && store.getState().conversation.selectedConversation.title !== "New Chat") {
      getMessages(id).then(data=>{
        if (!active) return
        dispatch(setMessages(data))
        dispatch(setArtifacts(data.findLast(msg=>msg.artifacts?.length)?.artifacts || []))
      })
    }
    return ()=>{ active=false }
  },[dispatch,id,store])
  return (
    <div className='flex-1 flex flex-col min-w-0'>
      <Nav/>
      <MessageList onSuggest={setValue}/>
      <ChatInput value={value} setValue={setValue}/>
    </div>
  )
}

export default ChatArea
