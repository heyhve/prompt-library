import { communityPrompts } from '@/lib/community';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { collection, query, getDocs, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Prompt } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { ModelIcon } from '@/components/ModelIcon';
import { Badge } from '@/components/ui/badge';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SearchModal({ isOpen, onClose }: SearchModalProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');

  const { data: prompts } = useQuery({
    // Keep this separate from the Home feed cache: both previously used
    // ['prompts'] even though their query functions return different data.
    queryKey: ['prompt-search', user?.uid ?? 'signed-out'],
    queryFn: async () => {
      if (!db) return { prompts: [] as Prompt[], projects: [] as { id: string; name: string }[] };
      const [community, ownSnap, projectSnap] = await Promise.all([
        communityPrompts(),
        user ? getDocs(query(collection(db, 'prompts'), where('authorId', '==', user.uid))) : undefined,
        user ? getDocs(collection(db, 'users', user.uid, 'projects')) : undefined,
      ]);
      const merged = new Map(community.map(item => [item.id, item]));
      ownSnap?.docs.forEach(d => {
        if (!d.data().isDraft) merged.set(d.id, { ...d.data(), id: d.id } as Prompt);
      });
      const prompts = Array.from(merged.values());
      return { prompts, projects: (projectSnap?.docs ?? []).map((doc) => ({ id: doc.id, name: String(doc.data().name ?? 'Project') })) };
    }, enabled: isOpen, staleTime: 0
  });

  const terms = searchQuery.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const searchableText = (prompt: Prompt) => [prompt.title, prompt.description, prompt.content, prompt.theme, prompt.category, prompt.authorName, ...(prompt.tags ?? []), ...(prompt.modelType ?? [])].map((value) => String(value ?? '')).join(' ').toLocaleLowerCase();
  const filteredPrompts = prompts?.prompts.filter((prompt) => terms.length > 0 && terms.every((term) => searchableText(prompt).includes(term))).slice(0, 10);
  const filteredProjects = prompts?.projects.filter((project) => terms.length > 0 && terms.every((term) => project.name.toLocaleLowerCase().includes(term))).slice(0, 5);

  const handleSelect = (promptId: string) => {
    navigate(`/prompt/${promptId}`);
    onClose();
    setSearchQuery('');
  };
  const handleProjectSelect = (projectId: string) => { navigate(`/library?project=${projectId}`); onClose(); setSearchQuery(''); };

  // Reset search when modal closes
  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
    }
  }, [isOpen]);

  // Focus input when modal opens
  useEffect(() => {
    if (isOpen) {
      const input = document.getElementById('search-input');
      if (input) {
        input.focus();
      }
    }
  }, [isOpen]);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[600px] p-0">
        <div className="flex items-center border-b p-4">
          <MagnifyingGlassIcon className="w-5 h-5 text-muted-foreground mr-2" />
          <Input
            id="search-input"
            placeholder="Search prompts..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border-0 focus-visible:ring-0 focus-visible:ring-offset-0 px-0"
          />
        </div>
        <div className="max-h-[400px] overflow-y-auto">
          {filteredPrompts?.length === 0 && filteredProjects?.length === 0 ? (
            <div className="p-4 text-sm text-muted-foreground text-center">
              {searchQuery ? 'No prompts found' : 'Start typing to search...'}
            </div>
          ) : (
            <div className="py-2">
              {filteredProjects?.map((project) => <button key={`project-${project.id}`} className="w-full px-4 py-3 text-left hover:bg-accent" onClick={() => handleProjectSelect(project.id)}><div className="font-medium">{project.name}</div><div className="text-xs text-muted-foreground">Project</div></button>)}
              {filteredPrompts?.map((prompt) => (
                <button
                  key={prompt.id}
                  className="w-full px-4 py-3 text-left hover:bg-accent hover:text-black focus:bg-accent focus:text-black outline-none"
                  onClick={() => handleSelect(prompt.id)}
                >
                  <div className="flex flex-col gap-1">
                    {/* First row: Model icon and title */}
                    <div className="flex items-center gap-2">
                      <ModelIcon model={prompt.modelType?.[0] ?? 'All AI Models'} className="w-4 h-4" />
                      <div className="font-medium truncate">{prompt.title}</div><span className="text-xs text-muted-foreground">{user && prompt.authorId === user.uid ? 'Your prompt' : 'Community prompt'}</span>
                    </div>
                    {/* Second row: Description */}
                    <div className="text-sm text-muted-foreground line-clamp-1">
                      {prompt.description}
                    </div>
                    {/* Third row: Category and tags */}
                    <div className="flex items-center gap-2 text-xs">
                      <Badge variant="secondary" className="rounded-full">
                        {prompt.theme || prompt.category || 'General'}
                      </Badge>
                      {prompt.tags?.slice(0, 3).map((tag) => (
                        <Badge 
                          key={tag} 
                          variant="outline" 
                          className="rounded-full text-xs"
                        >
                          {tag}
                        </Badge>
                      ))}
                      {prompt.tags?.length > 3 && (
                        <span className="text-xs text-muted-foreground">
                          +{prompt.tags.length - 3} more
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
